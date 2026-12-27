import t from "tap";
import { isSensitiveKey, REDACTED, redact, redactUrl } from "../../src/logging/redact.ts";

t.test("isSensitiveKey", async (t) => {
  for (const key of [
    "password",
    "newPassword",
    "passwd",
    "clientSecret",
    "BETTER_AUTH_SECRET",
    "token",
    "refresh_token",
    "cookie",
    "set-cookie",
    "authorization",
    "x-api-key",
    "apiKey",
    "credentials",
    "accessKeyId",
    "S3_SECRET_ACCESS_KEY",
    "X-Amz-Credential",
    "X-Amz-Signature",
  ]) {
    t.ok(isSensitiveKey(key), key);
  }
  for (const key of ["email", "name", "url", "statusCode", "keyword"]) {
    t.notOk(isSensitiveKey(key), key);
  }
});

t.test("redact replaces sensitive values at any depth", async (t) => {
  const input = {
    user: { email: "a@b.c", password: "hunter2" },
    headers: { authorization: "Bearer abc", accept: "*/*" },
    list: [{ token: "t1" }, { nested: [{ apiKey: "k" }] }],
    count: 3,
  };

  t.same(redact(input), {
    user: { email: "a@b.c", password: REDACTED },
    headers: { authorization: REDACTED, accept: "*/*" },
    list: [{ token: REDACTED }, { nested: [{ apiKey: REDACTED }] }],
    count: 3,
  });
  t.equal(input.user.password, "hunter2", "leaves the input untouched");
});

t.test("redact handles shared and circular references", async (t) => {
  const shared = { secret: "s" };
  const circular: Record<string, unknown> = { name: "loop" };
  circular.self = circular;

  t.same(redact({ a: shared, b: shared }), { a: { secret: REDACTED }, b: { secret: REDACTED } });
  t.same(redact(circular), { name: "loop", self: "[circular]" });
});

t.test("redact passes other values through", async (t) => {
  const error = new Error("boom");
  const date = new Date(0);
  const bare = Object.assign(Object.create(null), { token: "t" });

  t.equal(redact(error), error);
  t.equal(redact(date), date);
  t.equal(redact("text"), "text");
  t.equal(redact(null), null);
  t.same(redact(bare), { token: REDACTED }, "objects without prototype count as plain");
});

t.test("redactUrl", async (t) => {
  const cases: [string, string][] = [
    ["/status", "/status"],
    ["/verify?token=abc&lang=de", `/verify?token=${REDACTED}&lang=de`],
    ["/cb?code=1&client%5Fsecret=x", `/cb?code=1&client%5Fsecret=${REDACTED}`],
    [
      "/o?X-Amz-Credential=AK%2Ffsn1&X-Amz-Signature=abc&X-Amz-Expires=600",
      `/o?X-Amz-Credential=${REDACTED}&X-Amz-Signature=${REDACTED}&X-Amz-Expires=600`,
    ],
    ["/search?q=a+b&flag", "/search?q=a+b&flag"],
    ["/bad?%E0%A4%A=1&api_key=k", `/bad?%E0%A4%A=1&api_key=${REDACTED}`],
    [
      "/internal/v1/auth/reset-password/abc123?callbackURL=x",
      `/internal/v1/auth/reset-password/${REDACTED}?callbackURL=x`,
    ],
    ["/internal/v1/auth/reset-password", "/internal/v1/auth/reset-password"],
    [
      "/internal/v1/auth/callback/google?state=s&code=c&scope=email",
      `/internal/v1/auth/callback/google?state=${REDACTED}&code=${REDACTED}&scope=email`,
    ],
    [
      "/internal/v1/auth/callback/apple/?code=c&lang=de",
      `/internal/v1/auth/callback/apple/?code=${REDACTED}&lang=de`,
    ],
    ["/internal/v1/locations?search=Weg+5&x=1", `/internal/v1/locations?search=${REDACTED}&x=1`],
    ["/internal/v1/icons?search=map", "/internal/v1/icons?search=map"],
    ["/internal/v1/pages?code=quiz&state=draft", "/internal/v1/pages?code=quiz&state=draft"],
  ];
  for (const [input, expected] of cases) t.equal(redactUrl(input), expected, input);
});
