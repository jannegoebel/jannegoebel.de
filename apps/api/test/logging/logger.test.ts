import Fastify from "fastify";
import { Writable } from "node:stream";
import t from "tap";
import {
  loggerOptions,
  REQUEST_ID_HEADER,
  requestLoggingOptions,
} from "../../src/logging/logger.ts";
import { REDACTED } from "../../src/logging/redact.ts";
import { requestIdPlugin } from "../../src/logging/request-id.ts";

type LogLine = Record<string, any>;

async function buildApp() {
  const lines: LogLine[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()));
      callback();
    },
  });

  const app = Fastify({
    logger: { ...loggerOptions({ NODE_ENV: "test", LOG_LEVEL: "info" }), stream },
    ...requestLoggingOptions({ quietPaths: ["/quiet"] }),
  });
  await app.register(requestIdPlugin);

  app.get("/echo", async (request) => {
    request.log.info({ headers: request.headers, body: { email: "a@b.c", password: "p" } }, "echo");
    return { ok: true };
  });
  app.get("/quiet", async () => ({ ok: true }));
  app.get("/fail", async () => {
    throw Object.assign(new Error("boom"), { secret: "s3cret", details: { token: "t" } });
  });

  t.teardown(() => app.close());
  return { app, lines };
}

t.test("generates a request ID, echoes it and logs it", async (t) => {
  const { app, lines } = await buildApp();
  const response = await app.inject({ url: "/echo" });

  const id = response.headers[REQUEST_ID_HEADER];
  t.match(id, /^[0-9a-f-]{36}$/);
  const requestLines = lines.filter((line) => line.requestId === id);
  t.same(
    requestLines.map((line) => line.msg),
    ["incoming request", "echo", "request completed"],
  );
});

t.test("keeps a valid incoming request ID", async (t) => {
  const { app } = await buildApp();
  const response = await app.inject({
    url: "/echo",
    headers: { [REQUEST_ID_HEADER]: "abc.DEF_123-x" },
  });

  t.equal(response.headers[REQUEST_ID_HEADER], "abc.DEF_123-x");
});

t.test("replaces an unsafe incoming request ID", async (t) => {
  const { app } = await buildApp();
  for (const unsafe of ["has space", "line\nbreak", "x".repeat(129)]) {
    const response = await app.inject({ url: "/echo", headers: { [REQUEST_ID_HEADER]: unsafe } });
    t.match(response.headers[REQUEST_ID_HEADER], /^[0-9a-f-]{36}$/, JSON.stringify(unsafe));
  }
});

t.test("redacts headers, bodies and query tokens", async (t) => {
  const { app, lines } = await buildApp();
  await app.inject({
    url: "/echo?token=abc&lang=de",
    headers: {
      authorization: "Bearer abc",
      cookie: "session=1",
      "x-api-key": "key",
      accept: "*/*",
    },
  });

  const incoming = lines.find((line) => line.msg === "incoming request");
  t.equal(incoming?.req.url, `/echo?token=${REDACTED}&lang=de`);

  const echo = lines.find((line) => line.msg === "echo");
  t.match(echo, {
    headers: { authorization: REDACTED, cookie: REDACTED, "x-api-key": REDACTED, accept: "*/*" },
    body: { email: "a@b.c", password: REDACTED },
  });
  t.notMatch(JSON.stringify(lines), /Bearer abc|session=1|"key"/);
});

t.test("redacts error properties", async (t) => {
  const { app, lines } = await buildApp();
  await app.inject({ url: "/fail" });

  const logged = lines.find((line) => line.err);
  t.match(logged?.err, { message: "boom", secret: REDACTED, details: { token: REDACTED } });
  t.match(logged?.err.stack, /Error: boom/);
});

t.test("loggerOptions", async (t) => {
  t.match(loggerOptions({ NODE_ENV: "development", LOG_LEVEL: "debug" }), {
    level: "debug",
    transport: { target: "pino-pretty" },
  });
  t.notOk("transport" in loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "info" }));
});

t.test("does not log requests to quiet paths", async (t) => {
  const { app, lines } = await buildApp();
  await app.inject({ url: "/quiet" });

  t.same(lines, []);
});
