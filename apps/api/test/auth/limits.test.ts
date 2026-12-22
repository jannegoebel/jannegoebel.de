import t from "tap";
import { createRateLimiter } from "../../src/infrastructure/rate-limit.ts";
import { buildTestApp } from "../helpers/app.ts";
import { captureMails, createUser, PASSWORD, postAuth, signIn, USER } from "../helpers/auth.ts";

const wrong = { email: USER.email, password: "wrong-password" };

t.test("five sign-ins a minute per IP, by email and username together", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const ip = "203.0.113.10";

  const statuses = [];
  for (let index = 0; index < 3; index++) {
    statuses.push((await postAuth(app, "/sign-in/email", wrong, { ip })).statusCode);
  }
  for (let index = 0; index < 2; index++) {
    statuses.push(
      (
        await postAuth(
          app,
          "/sign-in/username",
          { username: "janne", password: "nope-nope" },
          { ip },
        )
      ).statusCode,
    );
  }
  t.same(statuses, [401, 401, 401, 401, 401]);

  // Even the right password has to wait now; the limit protects it from being guessed.
  const limited = await signIn(app, { ip });
  t.equal(limited.statusCode, 429);
  const seconds = Number(limited.headers["retry-after"]);
  t.ok(seconds > 0 && seconds <= 60, "says how long to wait");
  t.equal(limited.headers["x-retry-after"], limited.headers["retry-after"]);

  t.equal((await signIn(app, { ip: "203.0.113.11" })).statusCode, 200, "other IPs are not");
});

t.test("forged X-Forwarded-For does not make a new client", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const ip = "203.0.113.20";

  for (let index = 0; index < 5; index++) {
    await postAuth(app, "/sign-in/email", wrong, {
      ip,
      headers: { "x-forwarded-for": `192.0.2.${index}` },
    });
  }
  const response = await signIn(app, { ip, headers: { "x-forwarded-for": "192.0.2.200" } });
  t.equal(response.statusCode, 429);
});

t.test("behind the proxy, the forwarded address counts", async (t) => {
  const app = await buildTestApp(t, { environment: { TRUST_PROXY: true } });
  await createUser(app);

  for (let index = 0; index < 5; index++) {
    await postAuth(app, "/sign-in/email", wrong, {
      ip: "10.0.0.2",
      headers: { "x-forwarded-for": "203.0.113.30" },
    });
  }
  const sameClient = await signIn(app, {
    ip: "10.0.0.2",
    headers: { "x-forwarded-for": "203.0.113.30" },
  });
  const otherClient = await signIn(app, {
    ip: "10.0.0.2",
    headers: { "x-forwarded-for": "203.0.113.31" },
  });
  t.same([sameClient.statusCode, otherClient.statusCode], [429, 200]);
});

t.test("three mails per IP in five minutes, of any kind", async (t) => {
  const app = await buildTestApp(t);
  captureMails(app);
  await createUser(app);
  const ip = "203.0.113.40";
  const body = { email: "stranger@example.test" };

  const statuses = [
    (await postAuth(app, "/sign-in/magic-link", body, { ip })).statusCode,
    (await postAuth(app, "/request-password-reset", body, { ip })).statusCode,
    (await postAuth(app, "/send-verification-email", body, { ip })).statusCode,
    (await postAuth(app, "/sign-in/magic-link", body, { ip })).statusCode,
  ];
  t.same(statuses, [200, 200, 200, 429]);
  const limited = await postAuth(app, "/request-password-reset", body, { ip });
  t.ok(Number(limited.headers["retry-after"]) > 60, "the window is five minutes");
});

t.test("the limiter counts in Redis, per key and window", async (t) => {
  const app = await buildTestApp(t);
  const limiter = createRateLimiter(app.redis, "limiter-test");
  const rule = { window: 60, max: 2 };

  const decisions = [];
  for (let index = 0; index < 3; index++) decisions.push(await limiter.consume("a", rule));
  t.match(decisions, [
    { allowed: true, retryAfter: null },
    { allowed: true, retryAfter: null },
    { allowed: false, retryAfter: Number },
  ]);
  t.ok(decisions[2]!.retryAfter! <= 60);
  t.match(await limiter.consume("b", rule), { allowed: true });

  // A key without expiry, e.g. after a crash between both commands, gets one.
  await app.redis.set("limiter-test:c", "5");
  t.match(await limiter.consume("c", rule), { allowed: false });
  t.ok((await app.redis.ttl("limiter-test:c")) > 0);
});

t.test("the right password works once the window is over", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const ip = "203.0.113.50";
  for (let index = 0; index < 5; index++) await postAuth(app, "/sign-in/email", wrong, { ip });

  await app.redis.del(`auth-rate-limit:${ip}|sign-in`);
  t.equal((await signIn(app, { ip }, PASSWORD)).statusCode, 200);
});

t.test("confirming the address counts as signing in", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app, { emailVerified: false });
  const ip = "203.0.113.60";
  for (let index = 0; index < 5; index++) await postAuth(app, "/sign-in/email", wrong, { ip });

  const response = await app.inject({
    method: "POST",
    url: "/internal/v1/email-verification",
    payload: { token: "anything", password: PASSWORD },
    remoteAddress: ip,
  });
  t.same([response.statusCode, response.json().message], [429, "rate_limited"]);
  t.ok(Number(response.headers["retry-after"]) > 0);
});

t.test("reading the session is not limited", async (t) => {
  const app = await buildTestApp(t);
  const statuses = new Set<number>();
  for (let index = 0; index < 70; index++) {
    const response = await app.inject({
      url: "/internal/v1/auth/get-session",
      remoteAddress: "203.0.113.70",
    });
    statuses.add(response.statusCode);
  }
  t.same([...statuses], [200]);
});
