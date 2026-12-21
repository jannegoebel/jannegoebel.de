import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { magicLink, username } from "better-auth/plugins";
import type { FastifyBaseLogger } from "fastify";
import type { Db, MongoClient } from "mongodb";
import type { Environment } from "../config/environment.ts";
import type { Language } from "../i18n/languages.ts";
import type { RateLimiter, RateLimitRule } from "../infrastructure/rate-limit.ts";
import type { LinkMail, MailMessage } from "../mail/messages.ts";
import type { AuditRecord } from "../modules/audit/service.ts";
import { currentAuthRequest } from "./request.ts";
import type { RecipientLimit } from "./recipient-limit.ts";

export const AUTH_BASE_PATH = "/internal/v1/auth";
/** Set by the API to the IP Fastify resolved (honouring TRUST_PROXY); a client's own is replaced. */
export const CLIENT_IP_HEADER = "x-jannegoebel-client-ip";
export const COOKIE_PREFIX = "jannegoebel";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long the links in mails work; the mails say so, too. */
export const LINK_LIFETIME = {
  "verify-email": DAY,
  "magic-link": 15 * MINUTE,
  "reset-password": HOUR,
} as const satisfies Record<LinkMail, number>;

/** Where a link in a mail leads: a page of the dashboard, with the token in the fragment. */
const LINK_PAGES = {
  "verify-email": "/verify-email",
  "magic-link": "/magic-link",
  "reset-password": "/reset-password",
} as const satisfies Record<LinkMail, string>;

/** Where better-auth's counts per IP live in Redis; the API's own sign-in routes share them. */
export const AUTH_RATE_LIMIT_PREFIX = "auth-rate-limit";
/** Signing in, per IP: password, magic link and confirming the address together. */
export const SIGN_IN_LIMIT: RateLimitRule = { window: MINUTE, max: 5 };
/** Asking for a mail, per IP: magic link, reset and verification together. */
const MAIL_LIMIT: RateLimitRule = { window: 5 * MINUTE, max: 3 };

/** Paths that share one count per IP. */
const LIMIT_GROUPS: Record<string, string> = {
  "/sign-in/email": "sign-in",
  "/sign-in/username": "sign-in",
  "/magic-link/verify": "sign-in",
  "/sign-in/magic-link": "mail",
  "/request-password-reset": "mail",
  "/send-verification-email": "mail",
};

/** The fields the app keeps on better-auth's user; none can be set through better-auth. */
export type AuthUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  name: string;
  language: Language;
};

export type AuthDependencies = {
  environment: Pick<Environment, "SERVER_URL" | "DASHBOARD_URL" | "BETTER_AUTH_SECRET">;
  database: Db;
  client: MongoClient;
  limiter: RateLimiter;
  recipients: RecipientLimit;
  mail: { send: (message: MailMessage) => Promise<void> };
  audit: { record: (event: AuditRecord) => Promise<void> };
  logger: FastifyBaseLogger;
};

export function createAuth({
  environment,
  database,
  client,
  limiter,
  recipients,
  mail,
  audit,
  logger,
}: AuthDependencies) {
  const { DASHBOARD_URL, SERVER_URL } = environment;

  /**
   * Mails a link, unless the address is not the one to send it to or the User already got too
   * many. Either way the client gets the same answer; the audit log tells which it was.
   */
  async function sendLink(user: AuthUser, template: LinkMail, token: string) {
    // Only verification goes to an address before it is proven.
    const proven = template === "verify-email" ? !user.emailVerified : user.emailVerified;
    const allowed = proven && (await recipients.allow(user.id));
    const request = currentAuthRequest();
    if (request) request.mail = allowed ? "queued" : "withheld";
    if (!allowed) return;
    await mail.send({
      to: user.email,
      name: user.name,
      language: user.language,
      template,
      url: `${DASHBOARD_URL}${LINK_PAGES[template]}#token=${token}`,
    });
  }

  /** Writes down what a request to better-auth did; calls from the server itself are not. */
  async function record(event: Omit<AuditRecord, "client">) {
    const request = currentAuthRequest();
    if (request) await audit.record({ ...event, client: request.client });
  }

  return betterAuth({
    appName: "jannegoebel.de",
    secret: environment.BETTER_AUTH_SECRET,
    baseURL: SERVER_URL,
    basePath: AUTH_BASE_PATH,
    trustedOrigins: [DASHBOARD_URL],
    telemetry: { enabled: false },
    // The adapter creates the indexes for unique fields itself on startup.
    database: mongodbAdapter(database, { client, transaction: true }),
    logger: {
      log: (level, message, ...args) => logger[level]({ args }, `better-auth: ${message}`),
    },
    user: {
      additionalFields: {
        language: { type: "string", required: true, defaultValue: "de", input: false },
        // The same value on every User, under a unique index: there can be only one (ADR 0001).
        singleton: {
          type: "boolean",
          required: true,
          defaultValue: true,
          unique: true,
          input: false,
          returned: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      // The only User comes from the first setup (ADR 0001).
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      resetPasswordTokenExpiresIn: LINK_LIFETIME["reset-password"],
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, token }) =>
        sendLink(user as unknown as AuthUser, "reset-password", token),
    },
    emailVerification: {
      expiresIn: LINK_LIFETIME["verify-email"],
      sendOnSignIn: false,
      autoSignInAfterVerification: false,
      sendVerificationEmail: ({ user, token }) =>
        sendLink(user as unknown as AuthUser, "verify-email", token),
    },
    // Tokens of reset links are stored as hashes, as magic links are.
    verification: { storeIdentifier: "hashed" },
    session: {
      expiresIn: 30 * DAY,
      updateAge: DAY,
      freshAge: HOUR,
      additionalFields: {
        // better-auth touches `updatedAt` once a day; the account page shows when a session was used.
        lastActiveAt: {
          type: "date",
          required: true,
          defaultValue: () => new Date(),
          input: false,
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        // Changing the password always ends the other sessions, whatever the client asks for.
        if (context.path === "/change-password") {
          return { context: { body: { ...context.body, revokeOtherSessions: true } } };
        }
      }),
      after: createAuthMiddleware(async (context) => {
        const returned = context.context.returned;
        const outcome = isAPIError(returned) ? "failed" : "succeeded";
        const mailOutcome = currentAuthRequest()?.mail === "queued" ? "succeeded" : "failed";

        switch (context.path) {
          case "/sign-in/email":
          case "/sign-in/username":
            await record({ type: "sign_in", outcome, method: "password" });
            return;
          case "/magic-link/verify":
            await record({ type: "sign_in", outcome, method: "magic_link" });
            return;
          case "/sign-in/magic-link":
            if (outcome === "succeeded") {
              await record({ type: "link.requested", outcome: mailOutcome, method: "magic_link" });
            }
            return;
          case "/request-password-reset":
            if (outcome === "succeeded") {
              await record({ type: "password.reset_requested", outcome: mailOutcome });
            }
            return;
          case "/reset-password":
            await record({ type: "password.reset", outcome });
            return;
          case "/change-password":
            await record({ type: "password.changed", outcome });
            return;
          case "/sign-out": {
            // Signing out without a session changes nothing worth writing down.
            const { name } = context.context.authCookies.sessionToken;
            if (await context.getSignedCookie(name, context.context.secret)) {
              await record({ type: "sign_out", outcome });
            }
            return;
          }
        }
      }),
    },
    rateLimit: {
      enabled: true,
      window: MINUTE,
      max: 60,
      customStorage: {
        // Keys are `ip|path`; grouped paths count together.
        consume: (key, rule) => {
          const separator = key.lastIndexOf("|");
          const path = key.slice(separator + 1);
          return limiter.consume(`${key.slice(0, separator)}|${LIMIT_GROUPS[path] ?? path}`, rule);
        },
      },
      customRules: {
        "/sign-in/magic-link": MAIL_LIMIT,
        "/request-password-reset": MAIL_LIMIT,
        "/send-verification-email": MAIL_LIMIT,
        "/sign-in/email": SIGN_IN_LIMIT,
        "/sign-in/username": SIGN_IN_LIMIT,
        "/magic-link/verify": SIGN_IN_LIMIT,
        "/reset-password": SIGN_IN_LIMIT,
        "/change-password": SIGN_IN_LIMIT,
      },
    },
    plugins: [
      username(),
      magicLink({
        expiresIn: LINK_LIFETIME["magic-link"],
        storeToken: "hashed",
        disableSignUp: true,
        // better-auth calls this for any address. Only the User's own, proven one gets a link.
        sendMagicLink: async ({ email, token }, context) => {
          const found = await context!.context.internalAdapter.findUserByEmail(email);
          if (found) return sendLink(found.user as unknown as AuthUser, "magic-link", token);
          const request = currentAuthRequest();
          if (request) request.mail = "withheld";
        },
      }),
    ],
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: SERVER_URL.startsWith("https://"),
      defaultCookieAttributes: { sameSite: "lax" },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
