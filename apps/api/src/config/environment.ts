import { z } from "zod";

/** A rule's message, keeping "is required" for missing variables. */
function rule(message: string): { error: z.core.$ZodErrorMap } {
  return { error: (issue) => (issue.input === undefined ? "is required" : message) };
}

/** An http(s) origin or base URL without trailing slashes, so paths can be appended directly. */
const httpUrl = z
  .url({ protocol: /^https?$/, ...rule("must be an http or https URL") })
  .transform((value) => value.replace(/\/+$/, ""));

const portError = "must be a port between 1 and 65535";

// A string first, so a missing port reports "is required" instead of failing as NaN.
const port = z
  .string()
  .pipe(
    z.coerce
      .number<string>({ error: portError })
      .int({ error: portError })
      .min(1, { error: portError })
      .max(65535, { error: portError }),
  );

const booleanString = z
  .enum(["true", "false"], rule('must be "true" or "false"'))
  .transform((value) => value === "true");

export const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().default("127.0.0.1"),
    PORT: port.default(4110),
    /** Where the worker process answers `/health`. */
    WORKER_PORT: port.default(4112),
    /** Where the API itself is reachable, e.g. for links in mails and the OpenAPI servers. */
    SERVER_URL: httpUrl,
    /** The only origin CORS allows, with credentials. */
    DASHBOARD_URL: httpUrl,
    /** The public website, e.g. for links to published pages. */
    WEBSITE_URL: httpUrl,
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    /** Trust X-Forwarded-* headers; only behind the reverse proxy. */
    TRUST_PROXY: booleanString.default(false),
    MONGO_URL: z.string().regex(/^mongodb(\+srv)?:\/\//, {
      error: "must start with mongodb:// or mongodb+srv://",
    }),
    MONGO_DATABASE: z.string(),
    REDIS_URL: z
      .string()
      .regex(/^rediss?:\/\//, { error: "must start with redis:// or rediss://" }),
    /** The SMTP server for mails; Mailpit in development. */
    MAIL_HOST: z.string(),
    MAIL_PORT: port,
    /** TLS from the start (port 465). Otherwise STARTTLS, if the server offers it. */
    MAIL_SECURE: booleanString.default(false),
    MAIL_USER: z.string().optional(),
    MAIL_PASS: z.string().optional(),
    /** The sender's address. */
    MAIL_FROM: z.email(rule("must be an email address")),
    /** Set by the image build; without it the status falls back to `git rev-parse`. */
    GIT_COMMIT: z
      .string()
      .regex(/^[0-9a-f]{7,40}$/, { error: "must be a commit hash of 7 to 40 hex characters" })
      .optional(),
  })
  .refine((environment) => !environment.MAIL_USER === !environment.MAIL_PASS, {
    path: ["MAIL_USER"],
    error: "must be set together with MAIL_PASS",
  });

export type Environment = Readonly<z.infer<typeof environmentSchema>>;

export type EnvironmentResult =
  | { ok: true; environment: Environment }
  | { ok: false; problems: string[] };

/**
 * Validates environment variables. Blank values count as unset. Problems name the variable and
 * the rule it breaks, never the value, so secrets in connection strings stay out of the logs.
 */
export function parseEnvironment(source: NodeJS.ProcessEnv): EnvironmentResult {
  const present = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ""),
  );
  const result = environmentSchema.safeParse(present, {
    error: (issue) => (issue.input === undefined ? "is required" : undefined),
  });

  if (!result.success) {
    return {
      ok: false,
      problems: result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    };
  }

  return { ok: true, environment: Object.freeze(result.data) };
}

function exitWithProblems(problems: string[]): never {
  console.error(
    ["Invalid environment:", ...problems.map((problem) => `  - ${problem}`)].join("\n"),
  );
  process.exit(1);
}

/** Parses the environment once at startup and exits with a readable list of problems. */
export function loadEnvironment(
  source: NodeJS.ProcessEnv,
  fail: (problems: string[]) => never = exitWithProblems,
): Environment {
  const result = parseEnvironment(source);
  return result.ok ? result.environment : fail(result.problems);
}
