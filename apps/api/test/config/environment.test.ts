import t from "tap";
import { loadEnvironment, parseEnvironment } from "../../src/config/environment.ts";

const valid = {
  SERVER_URL: "http://127.0.0.1:4110",
  DASHBOARD_URL: "http://127.0.0.1:5110/",
  WEBSITE_URL: "http://127.0.0.1:4310//",
  MONGO_URL: "mongodb://root:mongo-secret@127.0.0.1:27118/?replicaSet=rs0",
  MONGO_DATABASE: "jannegoebel",
  REDIS_URL: "redis://127.0.0.1:6480/0",
  BETTER_AUTH_SECRET: "a-secret-of-at-least-thirty-two-characters",
  WEBSITE_PURGE_SECRET: "another-secret-of-thirty-two-characters",
  MAIL_HOST: "127.0.0.1",
  MAIL_PORT: "1126",
  MAIL_FROM: "info@example.test",
};

function problemsFor(source: NodeJS.ProcessEnv): string[] {
  const result = parseEnvironment(source);
  return result.ok ? [] : result.problems;
}

t.test("parses a valid environment with defaults", async (t) => {
  const result = parseEnvironment(valid);
  if (!result.ok) return t.fail(result.problems.join(", "));

  t.same(result.environment, {
    NODE_ENV: "development",
    HOST: "127.0.0.1",
    PORT: 4110,
    WORKER_PORT: 4112,
    SERVER_URL: "http://127.0.0.1:4110",
    DASHBOARD_URL: "http://127.0.0.1:5110",
    WEBSITE_URL: "http://127.0.0.1:4310",
    LOG_LEVEL: "info",
    TRUST_PROXY: false,
    MONGO_URL: valid.MONGO_URL,
    MONGO_DATABASE: "jannegoebel",
    REDIS_URL: valid.REDIS_URL,
    BETTER_AUTH_SECRET: valid.BETTER_AUTH_SECRET,
    WEBSITE_PURGE_SECRET: valid.WEBSITE_PURGE_SECRET,
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "127.0.0.1",
    MAIL_PORT: 1126,
    MAIL_SECURE: false,
    MAIL_FROM: "info@example.test",
    S3_FORCE_PATH_STYLE: false,
    PHOTON_URL: "https://photon.komoot.io",
  });
  t.notOk("GIT_COMMIT" in result.environment);
  t.ok(Object.isFrozen(result.environment));
});

t.test("coerces port and boolean strings and ignores unknown variables", async (t) => {
  const result = parseEnvironment({
    ...valid,
    PORT: "8080",
    TRUST_PROXY: "true",
    GIT_COMMIT: "57a87fa",
    PATH: "/bin",
  });
  if (!result.ok) return t.fail(result.problems.join(", "));

  t.equal(result.environment.PORT, 8080);
  t.equal(result.environment.TRUST_PROXY, true);
  t.equal(result.environment.GIT_COMMIT, "57a87fa");
  t.notOk("PATH" in result.environment);
});

t.test("treats blank values as unset", async (t) => {
  const result = parseEnvironment({ ...valid, PORT: " ", GIT_COMMIT: "", MONGO_DATABASE: "" });

  t.same(result, { ok: false, problems: ["MONGO_DATABASE: is required"] });
});

t.test("reports each missing required variable", async (t) => {
  for (const name of Object.keys(valid)) {
    const { [name as keyof typeof valid]: _, ...rest } = valid;
    t.same(problemsFor(rest), [`${name}: is required`], name);
  }
});

t.test("reports each invalid variable", async (t) => {
  const cases: [string, string, string][] = [
    ["NODE_ENV", "staging", "NODE_ENV: Invalid option"],
    ["PORT", "http", "PORT: must be a port between 1 and 65535"],
    ["PORT", "0", "PORT: must be a port between 1 and 65535"],
    ["PORT", "70000", "PORT: must be a port between 1 and 65535"],
    ["PORT", "41.5", "PORT: must be a port between 1 and 65535"],
    ["SERVER_URL", "127.0.0.1:4110", "SERVER_URL: must be an http or https URL"],
    ["DASHBOARD_URL", "ftp://127.0.0.1", "DASHBOARD_URL: must be an http or https URL"],
    ["WEBSITE_URL", "jannegoebel.de", "WEBSITE_URL: must be an http or https URL"],
    ["LOG_LEVEL", "verbose", "LOG_LEVEL: Invalid option"],
    ["TRUST_PROXY", "yes", 'TRUST_PROXY: must be "true" or "false"'],
    [
      "MONGO_URL",
      "postgres://127.0.0.1",
      "MONGO_URL: must start with mongodb:// or mongodb+srv://",
    ],
    ["REDIS_URL", "127.0.0.1:6480", "REDIS_URL: must start with redis:// or rediss://"],
    ["BETTER_AUTH_SECRET", "x".repeat(31), "BETTER_AUTH_SECRET: must be at least 32 characters"],
    [
      "WEBSITE_PURGE_SECRET",
      "x".repeat(31),
      "WEBSITE_PURGE_SECRET: must be at least 32 characters",
    ],
    ["GOOGLE_CLIENT_ID", "id", "GOOGLE_CLIENT_ID: must be set together with GOOGLE_CLIENT_SECRET"],
    [
      "GOOGLE_CLIENT_SECRET",
      "x",
      "GOOGLE_CLIENT_ID: must be set together with GOOGLE_CLIENT_SECRET",
    ],
    ["MAIL_TRANSPORT", "sendgrid", 'MAIL_TRANSPORT: must be "smtp" or "graph"'],
    ["MAIL_PORT", "smtp", "MAIL_PORT: must be a port between 1 and 65535"],
    ["MAIL_SECURE", "1", 'MAIL_SECURE: must be "true" or "false"'],
    ["MAIL_FROM", "jannegoebel.de", "MAIL_FROM: must be an email address"],
    ["MAIL_USER", "smtp-user", "MAIL_USER: must be set together with MAIL_PASS"],
    ["MAIL_PASS", "smtp-pass", "MAIL_USER: must be set together with MAIL_PASS"],
    ["GIT_COMMIT", "57a87f", "GIT_COMMIT: must be a commit hash of 7 to 40 hex characters"],
    ["GIT_COMMIT", "main", "GIT_COMMIT: must be a commit hash of 7 to 40 hex characters"],
  ];

  for (const [name, value, expected] of cases) {
    const problems = problemsFor({ ...valid, [name]: value });
    t.equal(problems.length, 1, `${name}=${value} gives one problem`);
    t.match(problems[0], expected, `${name}=${value}`);
  }
});

t.test("Graph needs its own variables, and none of SMTP's", async (t) => {
  const { MAIL_HOST: _host, MAIL_PORT: _port, ...withoutSmtp } = valid;
  const graph = {
    ...withoutSmtp,
    MAIL_TRANSPORT: "graph",
    GRAPH_TENANT_ID: "11111111-1111-4111-8111-111111111111",
    GRAPH_CLIENT_ID: "22222222-2222-4222-8222-222222222222",
    GRAPH_CLIENT_SECRET: "client-secret",
    GRAPH_SECRET_EXPIRES_AT: "2027-12-31",
  };
  const result = parseEnvironment(graph);
  t.match(result, {
    ok: true,
    environment: { MAIL_TRANSPORT: "graph", MAIL_FROM: valid.MAIL_FROM },
  });

  t.same(problemsFor({ ...withoutSmtp, MAIL_TRANSPORT: "graph" }), [
    "GRAPH_TENANT_ID: is required",
    "GRAPH_CLIENT_ID: is required",
    "GRAPH_CLIENT_SECRET: is required",
    "GRAPH_SECRET_EXPIRES_AT: is required",
  ]);
  t.same(problemsFor({ ...graph, GRAPH_TENANT_ID: "contoso", GRAPH_SECRET_EXPIRES_AT: "2027" }), [
    "GRAPH_TENANT_ID: must be a GUID",
    "GRAPH_SECRET_EXPIRES_AT: must be a date such as 2027-12-31",
  ]);
});

const storage = {
  S3_ENDPOINT: "http://127.0.0.1:9118/",
  S3_REGION: "us-east-1",
  S3_BUCKET: "jannegoebel",
  S3_ACCESS_KEY_ID: "access-key",
  S3_SECRET_ACCESS_KEY: "secret-key",
  S3_PUBLIC_URL: "http://127.0.0.1:9118/jannegoebel/",
  S3_PREFIX: "development",
};

t.test("storage takes all S3 variables, or none outside production", async (t) => {
  const result = parseEnvironment({ ...valid, ...storage, S3_FORCE_PATH_STYLE: "true" });
  if (!result.ok) return t.fail(result.problems.join(", "));
  t.match(result.environment, {
    S3_ENDPOINT: "http://127.0.0.1:9118",
    S3_PUBLIC_URL: "http://127.0.0.1:9118/jannegoebel",
    S3_PREFIX: "development",
    S3_FORCE_PATH_STYLE: true,
  });

  t.same(problemsFor(valid), [], "none at all");
  t.same(problemsFor({ ...valid, S3_BUCKET: "jannegoebel", S3_PREFIX: "development" }), [
    "S3_ENDPOINT: must be set with the other S3 variables",
    "S3_REGION: must be set with the other S3 variables",
    "S3_ACCESS_KEY_ID: must be set with the other S3 variables",
    "S3_SECRET_ACCESS_KEY: must be set with the other S3 variables",
    "S3_PUBLIC_URL: must be set with the other S3 variables",
  ]);
  t.same(problemsFor({ ...valid, NODE_ENV: "production" }), [
    "S3_ENDPOINT: is required in production",
    "S3_REGION: is required in production",
    "S3_BUCKET: is required in production",
    "S3_ACCESS_KEY_ID: is required in production",
    "S3_SECRET_ACCESS_KEY: is required in production",
    "S3_PUBLIC_URL: is required in production",
    "S3_PREFIX: is required in production",
  ]);
});

t.test("the S3 prefix is lowercase segments that cannot leave the bucket's root", async (t) => {
  for (const prefix of ["production", "jannegoebel/next", "e2e"]) {
    t.same(problemsFor({ ...valid, ...storage, S3_PREFIX: prefix }), [], prefix);
  }
  for (const prefix of ["/production", "production/", "a//b", "../x", "Production", "a b"]) {
    t.same(
      problemsFor({ ...valid, ...storage, S3_PREFIX: prefix }),
      ["S3_PREFIX: must be lowercase letters, digits and dashes, in segments separated by /"],
      prefix,
    );
  }
});

t.test("a known API key for the e2e tests needs the dev routes", async (t) => {
  const E2E_API_KEY = `jg_${"a".repeat(43)}`;
  const s3 = {
    S3_ENDPOINT: "http://127.0.0.1:9119",
    S3_REGION: "us-east-1",
    S3_BUCKET: "jannegoebel",
    S3_ACCESS_KEY_ID: "id",
    S3_SECRET_ACCESS_KEY: "secret",
    S3_PUBLIC_URL: "http://127.0.0.1:9119/jannegoebel",
    S3_PREFIX: "e2e",
  };
  t.same(problemsFor({ ...valid, E2E_API_KEY }), [], "in development");
  t.same(
    problemsFor({ ...valid, ...s3, NODE_ENV: "production", DEV_ROUTES: "true", E2E_API_KEY }),
    [],
  );
  t.same(problemsFor({ ...valid, ...s3, NODE_ENV: "production", E2E_API_KEY }), [
    "E2E_API_KEY: is only allowed with the dev routes (DEV_ROUTES)",
  ]);
  t.same(problemsFor({ ...valid, E2E_API_KEY: "not-a-key" }), [
    "E2E_API_KEY: must look like an API key (jg_ and 43 characters)",
  ]);
});

t.test("never includes values in problems", async (t) => {
  const secret = "s3cret-password";
  const problems = problemsFor({
    MONGO_URL: `postgres://root:${secret}@127.0.0.1`,
    REDIS_URL: `http://:${secret}@127.0.0.1`,
    SERVER_URL: `not a url ${secret}`,
    WEBSITE_URL: `ftp://user:${secret}@127.0.0.1`,
  });

  t.ok(problems.length > 0);
  t.notMatch(problems.join("\n"), secret);
});

t.test("loadEnvironment returns the environment when valid", async (t) => {
  t.equal(loadEnvironment(valid).PORT, 4110);
});

t.test("loadEnvironment hands problems to the failure handler", async (t) => {
  t.throws(
    () =>
      loadEnvironment({}, (problems) => {
        throw new Error(problems.join("; "));
      }),
    { message: /SERVER_URL: is required/ },
  );
});

t.test("loadEnvironment exits with a readable list by default", async (t) => {
  const errors = t.capture(console, "error");
  t.intercept(process, "exit", {
    value: (code?: number) => {
      throw new Error(`exit ${code}`);
    },
  });

  t.throws(() => loadEnvironment({ ...valid, PORT: "nope" }), { message: "exit 1" });
  t.same(
    errors().map((call) => call.args),
    [["Invalid environment:\n  - PORT: must be a port between 1 and 65535"]],
  );
});
