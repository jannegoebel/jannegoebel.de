import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { magicLink, twoFactor, username } from "better-auth/plugins";
import type { FastifyBaseLogger } from "fastify";
import type { Db, MongoClient } from "mongodb";
import type { Environment } from "../config/environment.ts";
import type { Language } from "../i18n/languages.ts";
import type { RateLimiter, RateLimitRule } from "../infrastructure/rate-limit.ts";
import type { LinkMail, MailMessage } from "../mail/messages.ts";
import { type AuditSink, auditTrail, recordLinked } from "./audit.ts";
import type { DeviceRegistry } from "./devices.ts";
import { googleProvider, withoutTokens } from "./google.ts";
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

/** The second factor: a code by mail, valid for minutes, sent again after seconds. */
export const SIGN_IN_CODE = { digits: 6, minutes: 5, resendSeconds: 30, attempts: 5 } as const;
/** "Trust this device" spares the code for that long. */
const TRUSTED_DEVICE_SECONDS = 30 * DAY;
/** Changing how to sign in needs a sign-in younger than this; `session_not_fresh` otherwise. */
export const FRESH_SECONDS = HOUR;
const FRESH_PATHS = new Set([
  "/change-password",
  "/two-factor/enable",
  "/two-factor/disable",
  "/link-social",
  "/unlink-account",
]);
/** Codes are a step of signing in; switching them on goes through `/two-factor/enable`. */
const SIGN_IN_ONLY_PATHS = new Set(["/two-factor/send-otp", "/two-factor/verify-otp"]);

/** Paths that share one count per IP. */
const LIMIT_GROUPS: Record<string, string> = {
  "/sign-in/email": "sign-in",
  "/sign-in/username": "sign-in",
  "/magic-link/verify": "sign-in",
  "/two-factor/verify-otp": "sign-in",
  "/sign-in/social": "sign-in",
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
  environment: Pick<
    Environment,
    | "SERVER_URL"
    | "DASHBOARD_URL"
    | "BETTER_AUTH_SECRET"
    | "GOOGLE_CLIENT_ID"
    | "GOOGLE_CLIENT_SECRET"
  >;
  database: Db;
  client: MongoClient;
  limiter: RateLimiter;
  recipients: RecipientLimit;
  mail: { send: (message: MailMessage) => Promise<void> };
  audit: AuditSink;
  devices: DeviceRegistry;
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
  devices,
  logger,
}: AuthDependencies) {
  const { DASHBOARD_URL, SERVER_URL } = environment;
  const google = googleProvider(environment);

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
    ...(google && { socialProviders: { google } }),
    account: {
      // Google is recognised by its account id; nothing else is kept or refreshed.
      updateAccountOnSignIn: false,
      accountLinking: {
        enabled: true,
        // A Google account with the same address is not linked by itself, only on request.
        disableImplicitLinking: true,
        // Mails go to the User's own address, so Google's may be another one.
        allowDifferentEmails: true,
      },
    },
    // Where the way back from Google ends when better-auth no longer knows where it began.
    onAPIError: { errorURL: `${DASHBOARD_URL}/sign-in` },
    databaseHooks: {
      account: {
        create: {
          before: async (account) => ({ data: withoutTokens(account) }),
          after: async (account) => {
            if (account.providerId === "google") await recordLinked(audit);
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (SIGN_IN_ONLY_PATHS.has(context.path) && (await getSessionFromCtx(context))) {
          throw APIError.from("BAD_REQUEST", {
            code: "ALREADY_SIGNED_IN",
            message: "Codes are only for signing in",
          });
        }
        if (FRESH_PATHS.has(context.path)) {
          const session = await getSessionFromCtx(context);
          const age = session ? Date.now() - new Date(session.session.createdAt).getTime() : 0;
          if (age > FRESH_SECONDS * 1000) {
            throw APIError.from("FORBIDDEN", {
              code: "SESSION_NOT_FRESH",
              message: "Sign in again to change this",
            });
          }
        }
        // Changing the password always ends the other sessions, whatever the client asks for.
        if (context.path === "/change-password") {
          return { context: { body: { ...context.body, revokeOtherSessions: true } } };
        }
        // Only Google can be unlinked, never the password. better-auth wants the id of the account
        // record, which the dashboard need not know.
        if (context.path === "/unlink-account") {
          const session = await getSessionFromCtx(context);
          const accounts = session
            ? await context.context.internalAdapter.findAccounts(session.user.id)
            : [];
          const google = accounts.find(({ providerId }) => providerId === "google");
          return {
            context: {
              body: { ...context.body, providerId: "google", accountId: google?.id ?? "" },
            },
          };
        }
        // Switching the second factor on always means codes by mail.
        if (context.path === "/two-factor/enable") {
          return { context: { body: { ...context.body, method: "otp" } } };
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
        // Reading the session reveals nothing to guess; every page of the dashboard asks for it.
        "/get-session": false,
        "/sign-in/magic-link": MAIL_LIMIT,
        "/request-password-reset": MAIL_LIMIT,
        "/send-verification-email": MAIL_LIMIT,
        "/sign-in/email": SIGN_IN_LIMIT,
        "/sign-in/username": SIGN_IN_LIMIT,
        "/magic-link/verify": SIGN_IN_LIMIT,
        "/reset-password": SIGN_IN_LIMIT,
        "/change-password": SIGN_IN_LIMIT,
        "/two-factor/verify-otp": SIGN_IN_LIMIT,
        "/two-factor/send-otp": { window: SIGN_IN_CODE.resendSeconds, max: 1 },
        "/two-factor/enable": SIGN_IN_LIMIT,
        "/two-factor/disable": SIGN_IN_LIMIT,
        "/sign-in/social": SIGN_IN_LIMIT,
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
      twoFactor({
        issuer: "jannegoebel.de",
        totpOptions: { disable: true },
        otpOptions: {
          digits: SIGN_IN_CODE.digits,
          period: SIGN_IN_CODE.minutes,
          storeOTP: "hashed",
          allowedAttempts: SIGN_IN_CODE.attempts,
          sendOTP: async ({ user, otp }) => {
            const { id, email, name, language } = user as unknown as AuthUser;
            if (!(await recipients.allowCode(id))) return;
            await mail.send({ to: email, name, language, template: "sign-in-code", code: otp });
          },
        },
        trustDeviceMaxAge: TRUSTED_DEVICE_SECONDS,
      }),
      // Last, so it sees every other plugin's answer.
      auditTrail(audit, devices),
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
