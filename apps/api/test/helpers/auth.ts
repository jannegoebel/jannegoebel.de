import type { InjectOptions, LightMyRequestResponse } from "fastify";
import type { Application } from "../../src/app.ts";
import { AUTH_BASE_PATH, COOKIE_PREFIX } from "../../src/auth/auth.ts";
import type { LinkMail, MailMessage } from "../../src/mail/messages.ts";

export const DASHBOARD_ORIGIN = "http://127.0.0.1:5110";
export const PASSWORD = "correct-horse-battery";
export const FIREFOX =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0";

export const USER = {
  email: "janne@example.test",
  username: "janne",
  name: "Janne Göbel",
  language: "en",
} as const;

/** The one User, as the first setup will create them; verified unless said otherwise. */
export async function createUser(app: Application, { emailVerified = true } = {}) {
  const context = await app.auth.$context;
  const user = await context.internalAdapter.createUser(
    { ...USER, displayUsername: USER.username, emailVerified },
    { method: "email-password" },
  );
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await context.password.hash(PASSWORD),
  });
  return user;
}

/** Records the mails the API queues instead of queueing them. */
export function captureMails(app: Application) {
  const sent: MailMessage[] = [];
  app.mail.send = async (message) => {
    sent.push(message);
  };
  return sent;
}

/** The token of a link mail, from the fragment of its URL. */
export function tokenFrom(message: MailMessage | undefined, template: LinkMail): string {
  if (message?.template !== template) throw new Error(`Expected a ${template} mail`);
  const token = new URL(message.url).hash.replace(/^#token=/, "");
  if (!token) throw new Error("The link has no token");
  return token;
}

export type AuthCall = {
  cookie?: string;
  /** Each test client has its own IP, so the limits per IP stay out of the way. */
  ip?: string;
  headers?: Record<string, string>;
};

export function authRequest(
  app: Application,
  method: "GET" | "POST",
  path: string,
  { cookie, ip = "198.51.100.1", headers }: AuthCall = {},
  payload?: object,
) {
  return app.inject({
    method,
    url: `${AUTH_BASE_PATH}${path}`,
    remoteAddress: ip,
    headers: {
      origin: DASHBOARD_ORIGIN,
      "user-agent": FIREFOX,
      ...(cookie && { cookie }),
      ...headers,
    },
    ...(payload && { payload }),
  } satisfies InjectOptions);
}

export const postAuth = (app: Application, path: string, payload: object, call?: AuthCall) =>
  authRequest(app, "POST", path, call, payload);

export const getAuth = (app: Application, path: string, call?: AuthCall) =>
  authRequest(app, "GET", path, call);

export function signIn(app: Application, call?: AuthCall, password = PASSWORD) {
  return postAuth(app, "/sign-in/email", { email: USER.email, password }, call);
}

export const SESSION_COOKIE = `${COOKIE_PREFIX}.session_token`;
/** The cookies better-auth sets over plain http. */
export const COOKIE_NAMES = {
  session: SESSION_COOKIE,
  twoFactor: `${COOKIE_PREFIX}.two_factor`,
  trustDevice: `${COOKIE_PREFIX}.trust_device`,
} as const;

/** The session cookie a response sets, ready for a `cookie` header; ignores deletions. */
export function sessionCookie(response: LightMyRequestResponse): string {
  const cookie = response.cookies.find(
    (entry) => entry.name === SESSION_COOKIE && entry.value !== "" && entry.maxAge !== 0,
  );
  if (!cookie) throw new Error(`No session cookie in a ${response.statusCode} response`);
  return `${cookie.name}=${cookie.value}`;
}

/** The session behind a cookie, as the dashboard sees it; null without one. */
export async function sessionOf(app: Application, cookie: string) {
  return (await getAuth(app, "/get-session", { cookie })).json();
}

/** What the audit log holds, oldest first. */
export async function auditTrail(app: Application) {
  const { events } = await app.audit.list({ limit: 100 });
  return events.reverse();
}

/** The User, signed in: their id and the cookie for later requests. */
export async function signedIn(app: Application, call?: AuthCall) {
  const user = await createUser(app);
  const response = await signIn(app, call);
  return { userId: user.id, cookie: sessionCookie(response) };
}

/**
 * Every cookie a response sets, merged into a `cookie` header; cookies it clears are dropped. Carries
 * better-auth's cookies for the second factor and trusted devices along.
 */
export function mergeCookies(response: LightMyRequestResponse, existing = ""): string {
  const jar = new Map(
    existing
      .split("; ")
      .filter(Boolean)
      .map(
        (pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)] as const,
      ),
  );
  for (const cookie of response.cookies) {
    if (cookie.value === "" || cookie.maxAge === 0) jar.delete(cookie.name);
    else jar.set(cookie.name, cookie.value);
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}
