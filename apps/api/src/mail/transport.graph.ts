import nodemailer from "nodemailer";
import type { GraphEnvironment } from "../config/environment.ts";
import { MailDeliveryError } from "./delivery-error.ts";
import type { MailTransport, OutgoingMail } from "./transport.ts";

/** Per request. A mail takes two at most, and a worker that is stopped has ten seconds left. */
const TIMEOUT_MS = 4_500;
/** A token is replaced this long before it runs out, so none expires on the way. */
const RENEW_BEFORE_MS = 5 * 60_000;

type Token = { value: string; renewAt: number };

/** `Retry-After` in milliseconds; Graph sends seconds. */
function retryAfter(response: Response): number | undefined {
  const seconds = Number(response.headers.get("retry-after"));
  return seconds > 0 ? seconds * 1000 : undefined;
}

/** Whether the same request can work later: throttled, or a fault on Microsoft's side. */
const isTemporary = (status: number) => status === 429 || status >= 500;

async function post(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    const { name, cause } = error as { name: string; cause?: { code?: string } };
    throw new MailDeliveryError({ code: cause?.code ?? name, temporary: true });
  }
}

/** Codes such as `invalid_client` or `ErrorAccessDenied`; never the message, it can name people. */
async function failure(response: Response, temporary = isTemporary(response.status)) {
  const body = (await response.json().catch(() => ({}))) as {
    error?: string | { code?: string };
    error_codes?: number[];
  };
  const code = typeof body.error === "string" ? body.error : body.error?.code;
  return new MailDeliveryError({
    code: [code, ...(body.error_codes ?? []).map((each) => `AADSTS${each}`)].join(" "),
    status: response.status,
    temporary,
    retryAfterMs: retryAfter(response),
  });
}

/**
 * Sends as the mailbox MAIL_FROM through Microsoft Graph, with the app's own permission
 * (client credentials). The message goes out as MIME, so it is the same one SMTP would send.
 */
export function createGraphTransport(environment: GraphEnvironment): MailTransport {
  const { GRAPH_TENANT_ID, GRAPH_CLIENT_ID, GRAPH_CLIENT_SECRET, MAIL_FROM } = environment;
  const tokenUrl = `https://login.microsoftonline.com/${GRAPH_TENANT_ID}/oauth2/v2.0/token`;
  const sendUrl = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(MAIL_FROM)}/sendMail`;
  const composer = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: "windows",
  });

  let current: Promise<Token> | undefined;

  async function requestToken(): Promise<Token> {
    const response = await post(tokenUrl, {
      body: new URLSearchParams({
        client_id: GRAPH_CLIENT_ID,
        client_secret: GRAPH_CLIENT_SECRET,
        scope: "https://graph.microsoft.com/.default",
        grant_type: "client_credentials",
      }),
    });
    if (!response.ok) throw await failure(response);
    const body = (await response.json()) as { access_token: string; expires_in: number };
    return {
      value: body.access_token,
      renewAt: Date.now() + body.expires_in * 1000 - RENEW_BEFORE_MS,
    };
  }

  /** One token for all mails; those sent at the same time wait for the same request. */
  async function token(): Promise<string> {
    if (current && (await current).renewAt <= Date.now()) current = undefined;
    current ??= requestToken().catch((error: unknown) => {
      current = undefined;
      throw error;
    });
    return (await current).value;
  }

  async function mime(mail: OutgoingMail): Promise<string> {
    const { message } = await composer.sendMail(mail);
    return (message as Buffer).toString("base64");
  }

  return {
    sendMail: async (mail) => {
      const body = await mime(mail);
      const response = await post(sendUrl, {
        headers: { authorization: `Bearer ${await token()}`, "content-type": "text/plain" },
        body,
      });
      if (response.ok) return;
      // The token was withdrawn before its time: the next attempt asks for a new one.
      const rejected = response.status === 401;
      if (rejected) current = undefined;
      throw await failure(response, rejected || isTemporary(response.status));
    },
  };
}
