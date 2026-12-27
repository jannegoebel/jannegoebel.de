import { z } from "zod";
import { API_KEY_PATTERN } from "../modules/api-keys/key.ts";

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

/** Uploads work only with all of them; without any, they answer `storage_unavailable`. */
const STORAGE_VARIABLES = [
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_PUBLIC_URL",
  "S3_PREFIX",
] as const;

const baseSchema = z.object({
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
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  /** Trust X-Forwarded-* headers; only behind the reverse proxy. */
  TRUST_PROXY: booleanString.default(false),
  MONGO_URL: z.string().regex(/^mongodb(\+srv)?:\/\//, {
    error: "must start with mongodb:// or mongodb+srv://",
  }),
  MONGO_DATABASE: z.string(),
  REDIS_URL: z.string().regex(/^rediss?:\/\//, { error: "must start with redis:// or rediss://" }),
  /** Signs sessions and links; changing it signs everyone out and voids every link. */
  BETTER_AUTH_SECRET: z.string().min(32, rule("must be at least 32 characters")),
  /** Signs the worker's calls of the website's `POST /purge`; the website has the same. */
  WEBSITE_PURGE_SECRET: z.string().min(32, rule("must be at least 32 characters")),
  /** An OAuth client of type "Web application"; without both, Google appears nowhere. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** The sender's address; with Graph, the mailbox that sends. */
  MAIL_FROM: z.email(rule("must be an email address")),
  S3_ENDPOINT: httpUrl.optional(),
  S3_REGION: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  /** Where public objects are read from, with the bucket, e.g. `https://bucket.host`. */
  S3_PUBLIC_URL: httpUrl.optional(),
  /** Every key stays below it, e.g. `development`, so environments can share a bucket. */
  S3_PREFIX: z
    .string()
    .regex(
      /^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)*$/,
      rule("must be lowercase letters, digits and dashes, in segments separated by /"),
    )
    .optional(),
  /** Bucket in the path instead of the host name; local S3 needs it. */
  S3_FORCE_PATH_STYLE: booleanString.default(false),
  /** The location search of landmarks: the public server unless there is an own one. */
  PHOTON_URL: httpUrl.default("https://photon.komoot.io"),
  /**
   * The routes of the dashboard's and website's `/dev` pages. On outside production unless set;
   * the end-to-end tests turn them on in their production build.
   */
  DEV_ROUTES: booleanString.optional(),
  /** A key for the public API set up at every start, for the e2e website; only with the dev routes. */
  E2E_API_KEY: z
    .string()
    .regex(API_KEY_PATTERN, rule("must look like an API key (jg_ and 43 characters)"))
    .optional(),
  /** Set by the image build; without it the status falls back to `git rev-parse`. */
  GIT_COMMIT: z
    .string()
    .regex(/^[0-9a-f]{7,40}$/, { error: "must be a commit hash of 7 to 40 hex characters" })
    .optional(),
});

/** SMTP, for Mailpit in development and tests. */
const smtpSchema = z
  .object({
    MAIL_TRANSPORT: z.literal("smtp"),
    MAIL_HOST: z.string(),
    MAIL_PORT: port,
    /** TLS from the start (port 465). Otherwise STARTTLS, if the server offers it. */
    MAIL_SECURE: booleanString.default(false),
    MAIL_USER: z.string().optional(),
    MAIL_PASS: z.string().optional(),
  })
  .refine((environment) => !environment.MAIL_USER === !environment.MAIL_PASS, {
    path: ["MAIL_USER"],
    error: "must be set together with MAIL_PASS",
  });

/** Microsoft Graph, with the app registration that may send as MAIL_FROM. */
const graphSchema = z.object({
  MAIL_TRANSPORT: z.literal("graph"),
  GRAPH_TENANT_ID: z.guid(rule("must be a GUID")),
  GRAPH_CLIENT_ID: z.guid(rule("must be a GUID")),
  GRAPH_CLIENT_SECRET: z.string(),
  /** From the app registration; the app has no permission to read it. */
  GRAPH_SECRET_EXPIRES_AT: z.iso.date(rule("must be a date such as 2027-12-31")),
});

const mailSchema = z.discriminatedUnion("MAIL_TRANSPORT", [smtpSchema, graphSchema], {
  error: 'must be "smtp" or "graph"',
});

export const environmentSchema = z.intersection(
  baseSchema
    .refine((environment) => !environment.GOOGLE_CLIENT_ID === !environment.GOOGLE_CLIENT_SECRET, {
      path: ["GOOGLE_CLIENT_ID"],
      error: "must be set together with GOOGLE_CLIENT_SECRET",
    })
    // A known key belongs to the e2e tests only, never to a real installation.
    .refine((environment) => !environment.E2E_API_KEY || devRoutesEnabled(environment), {
      path: ["E2E_API_KEY"],
      error: "is only allowed with the dev routes (DEV_ROUTES)",
    })
    .superRefine((environment, context) => {
      const missing = STORAGE_VARIABLES.filter((name) => environment[name] === undefined);
      const required = environment.NODE_ENV === "production";
      if (missing.length === 0) return;
      if (missing.length === STORAGE_VARIABLES.length && !required) return;
      for (const name of missing) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: required
            ? "is required in production"
            : "must be set with the other S3 variables",
        });
      }
    }),
  mailSchema,
);

type BaseEnvironment = z.infer<typeof baseSchema>;
export type SmtpEnvironment = Readonly<BaseEnvironment & z.infer<typeof smtpSchema>>;
export type GraphEnvironment = Readonly<BaseEnvironment & z.infer<typeof graphSchema>>;
export type Environment = SmtpEnvironment | GraphEnvironment;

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
  const result = environmentSchema.safeParse(
    { MAIL_TRANSPORT: "smtp", ...present },
    {
      error: (issue) => (issue.input === undefined ? "is required" : undefined),
    },
  );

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

/** Whether the `/dev` routes exist: `DEV_ROUTES`, else everywhere but in production. */
export function devRoutesEnabled(
  environment: Pick<Environment, "DEV_ROUTES" | "NODE_ENV">,
): boolean {
  return environment.DEV_ROUTES ?? environment.NODE_ENV !== "production";
}
