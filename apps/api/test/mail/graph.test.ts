import t from "tap";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import type { GraphEnvironment } from "../../src/config/environment.ts";
import { createMailTransport, type OutgoingMail } from "../../src/mail/transport.ts";
import { LOGO_PATH } from "../../src/mail/worker.ts";
import { testEnvironment } from "../helpers/environment.ts";

const FAILED = "mail_delivery_failed";
const TENANT = "11111111-1111-4111-8111-111111111111";
const { MAIL_HOST: _host, MAIL_PORT: _port, MAIL_SECURE: _secure, ...base } = testEnvironment();
const environment: GraphEnvironment = {
  ...base,
  MAIL_TRANSPORT: "graph",
  GRAPH_TENANT_ID: TENANT,
  GRAPH_CLIENT_ID: "22222222-2222-4222-8222-222222222222",
  GRAPH_CLIENT_SECRET: "client secret&more",
  GRAPH_SECRET_EXPIRES_AT: "2027-12-31",
};

const mail: OutgoingMail = {
  from: { name: "jannegoebel.de", address: "info@example.test" },
  to: "janne@example.com",
  subject: "Bestätige deine E-Mail",
  html: '<p>Hallo Göbel</p><img src="cid:logo">',
  text: "Hallo Göbel",
  headers: { "Auto-Submitted": "auto-generated" },
  attachments: [{ filename: "logo.png", path: LOGO_PATH, cid: "logo" }],
};

/** Microsoft's two servers; any request that is not expected fails. */
function mockMicrosoft(test: { teardown: (fn: () => unknown) => void }) {
  const before = getGlobalDispatcher();
  const agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  test.teardown(async () => {
    setGlobalDispatcher(before);
    await agent.close();
  });

  const tokens: string[] = [];
  const sent: { body: string; authorization: string; contentType: string }[] = [];
  return {
    tokens,
    sent,
    allUsed: () => agent.assertNoPendingInterceptors(),
    token: (status = 200, body: object = { access_token: "token-1", expires_in: 3599 }) =>
      agent
        .get("https://login.microsoftonline.com")
        .intercept({ method: "POST", path: `/${TENANT}/oauth2/v2.0/token` })
        .reply((request) => {
          tokens.push(String(request.body));
          return { statusCode: status, data: body };
        }),
    send: (status = 202, body: object | string = "", headers: Record<string, string> = {}) =>
      agent
        .get("https://graph.microsoft.com")
        .intercept({ method: "POST", path: "/v1.0/users/info%40example.test/sendMail" })
        .reply((request) => {
          const given = new Headers(request.headers as Record<string, string>);
          sent.push({
            body: String(request.body),
            authorization: given.get("authorization")!,
            contentType: given.get("content-type")!,
          });
          return { statusCode: status, data: body, responseOptions: { headers } };
        }),
    sendFails: (code: string) =>
      agent
        .get("https://graph.microsoft.com")
        .intercept({ method: "POST", path: "/v1.0/users/info%40example.test/sendMail" })
        .replyWithError(Object.assign(new Error("connect failed"), { code })),
  };
}

t.test("signs in as the app and sends the mail as MIME", async (t) => {
  const microsoft = mockMicrosoft(t);
  microsoft.token();
  microsoft.send();
  await createMailTransport(environment).sendMail(mail);

  t.same(Object.fromEntries(new URLSearchParams(microsoft.tokens[0])), {
    client_id: environment.GRAPH_CLIENT_ID,
    client_secret: "client secret&more",
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  });
  const [request] = microsoft.sent;
  t.match(request, { authorization: "Bearer token-1", contentType: "text/plain" });
  const mime = Buffer.from(request!.body, "base64").toString();
  t.match(mime, /^From: "?jannegoebel\.de"? <info@example\.test>\r$/m);
  t.match(mime, /^To: janne@example\.com\r$/m);
  t.match(mime, /^Auto-Submitted: auto-generated\r$/m);
  t.match(mime, /^Subject: =\?UTF-8\?/m, "umlauts are encoded");
  t.match(mime, /^Content-Type: text\/plain/m);
  t.match(mime, /^Content-Type: text\/html/m);
  t.match(mime, /^Content-I[dD]: <logo>\r$/m);
  microsoft.allUsed();
});

t.test("asks for one token only, until it is about to expire", async (t) => {
  const microsoft = mockMicrosoft(t);
  const transport = createMailTransport(environment);
  microsoft.token();
  microsoft.send().times(3);
  await Promise.all([transport.sendMail(mail), transport.sendMail(mail)]);
  await transport.sendMail(mail);
  t.equal(microsoft.tokens.length, 1);

  // Five minutes before the end counts as expired.
  const now = Date.now();
  t.intercept(Date, "now", { value: () => now + 3599_000 - 5 * 60_000 });
  microsoft.token(200, { access_token: "token-2", expires_in: 3599 });
  microsoft.send();
  await transport.sendMail(mail);
  t.equal(microsoft.sent.at(-1)?.authorization, "Bearer token-2");
  microsoft.allUsed();
});

t.test("tells temporary from permanent failures", async (t) => {
  const graphError = (code: string) => ({ error: { code, message: "about janne@example.com" } });
  const cases = [
    [400, "ErrorMimeContentInvalidBase64String", false],
    [403, "ErrorAccessDenied", false],
    [404, "ErrorInvalidUser", false],
    [429, "TooManyRequests", true],
    [500, "InternalServerError", true],
    [503, "ServiceUnavailable", true],
  ] as const;
  for (const [status, code, temporary] of cases) {
    const microsoft = mockMicrosoft(t);
    microsoft.token();
    microsoft.send(status, graphError(code), status === 429 ? { "retry-after": "10" } : {});
    const error = await createMailTransport(environment)
      .sendMail(mail)
      .then(
        () => t.fail("must fail"),
        (reason: unknown) => reason,
      );
    t.match(error, {
      message: FAILED,
      code,
      status,
      temporary,
      retryAfterMs: status === 429 ? 10_000 : undefined,
    });
    t.notMatch(JSON.stringify(error), "janne@example.com");
  }
});

t.test("asks for a new token after Graph rejected one", async (t) => {
  const microsoft = mockMicrosoft(t);
  const transport = createMailTransport(environment);
  microsoft.token();
  microsoft.send(401, { error: { code: "InvalidAuthenticationToken" } });
  await t.rejects(transport.sendMail(mail), { message: FAILED, status: 401, temporary: true });

  microsoft.token(200, { access_token: "token-2", expires_in: 3599 });
  microsoft.send();
  await transport.sendMail(mail);
  t.equal(microsoft.sent.at(-1)?.authorization, "Bearer token-2");
});

t.test("an expired client secret is permanent and named in the log", async (t) => {
  const microsoft = mockMicrosoft(t);
  const transport = createMailTransport(environment);
  microsoft.token(401, {
    error: "invalid_client",
    error_description: "AADSTS7000222: The provided client secret keys are expired.",
    error_codes: [7000222],
  });
  await t.rejects(transport.sendMail(mail), {
    message: FAILED,
    code: "invalid_client AADSTS7000222",
    status: 401,
    temporary: false,
  });

  microsoft.token();
  microsoft.send();
  await t.resolves(transport.sendMail(mail), "a failed token request is not kept");
});

t.test("unreachable servers and unreadable answers are temporary", async (t) => {
  const microsoft = mockMicrosoft(t);
  const transport = createMailTransport(environment);
  microsoft.token();
  microsoft.sendFails("ECONNREFUSED");
  await t.rejects(transport.sendMail(mail), {
    message: FAILED,
    code: "ECONNREFUSED",
    temporary: true,
  });

  microsoft.send(502, "<html>Bad Gateway</html>");
  await t.rejects(transport.sendMail(mail), { message: FAILED, status: 502, temporary: true });
});

t.test("gives up on a server that does not answer", async (t) => {
  const microsoft = mockMicrosoft(t);
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const limits: number[] = [];
  t.intercept(AbortSignal, "timeout", {
    value: (limit: number) => {
      limits.push(limit);
      return timeout(50);
    },
  });
  microsoft.token();
  microsoft.send().delay(1_000);
  await t.rejects(createMailTransport(environment).sendMail(mail), {
    message: FAILED,
    code: "TimeoutError",
    temporary: true,
  });
  t.ok(limits[0]! + limits[1]! < 10_000, "both requests fit into the worker's shutdown");
});
