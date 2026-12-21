import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import type { AuditRecord } from "../modules/audit/service.ts";
import { currentAuthRequest } from "./request.ts";

export type AuditSink = { record: (event: AuditRecord) => Promise<void> };

/**
 * Writes down what a request to better-auth did. It is a plugin, added last, so it sees the answer
 * after every other plugin, e.g. that a password still needs a code. Calls from the server itself
 * are not written down.
 */
export function auditTrail(audit: AuditSink): BetterAuthPlugin {
  async function record(event: Omit<AuditRecord, "client">) {
    const request = currentAuthRequest();
    if (request) await audit.record({ ...event, client: request.client });
  }

  return {
    id: "jannegoebel-audit",
    hooks: {
      after: [
        {
          matcher: () => true,
          handler: createAuthMiddleware(async (context) => {
            const returned = context.context.returned;
            const outcome = isAPIError(returned) ? "failed" : "succeeded";
            const request = currentAuthRequest();
            const mailOutcome = request?.mail === "queued" ? "succeeded" : "failed";

            switch (context.path) {
              case "/sign-in/email":
              case "/sign-in/username":
                // The password was right, but the code is still to come; that step is recorded.
                if (returned && typeof returned === "object" && "twoFactorRedirect" in returned) {
                  return;
                }
                return record({ type: "sign_in", outcome, method: "password" });
              case "/two-factor/verify-otp":
                return record({ type: "sign_in", outcome, method: "password_and_code" });
              case "/magic-link/verify":
                return record({ type: "sign_in", outcome, method: "magic_link" });
              case "/callback/:id":
                // Linking is recorded when the account is created. Both ways end in a redirect.
                if (request?.linked) return;
                return record({
                  type: "sign_in",
                  outcome: context.context.newSession ? "succeeded" : "failed",
                  method: "google",
                });
              case "/sign-in/magic-link":
                if (outcome === "failed") return;
                return record({
                  type: "link.requested",
                  outcome: mailOutcome,
                  method: "magic_link",
                });
              case "/request-password-reset":
                if (outcome === "failed") return;
                return record({ type: "password.reset_requested", outcome: mailOutcome });
              case "/reset-password":
                return record({ type: "password.reset", outcome });
              case "/change-password":
                return record({ type: "password.changed", outcome });
              case "/two-factor/enable":
                return record({ type: "second_factor.enabled", outcome });
              case "/two-factor/disable":
                return record({ type: "second_factor.disabled", outcome });
              case "/unlink-account":
                return record({ type: "google.unlinked", outcome });
              case "/sign-out": {
                // Signing out without a session changes nothing worth writing down.
                const { name } = context.context.authCookies.sessionToken;
                if (await context.getSignedCookie(name, context.context.secret)) {
                  return record({ type: "sign_out", outcome });
                }
                return;
              }
            }
          }),
        },
      ],
    },
  };
}

/** For the hook that creates Google's account, which knows the outcome before any answer. */
export async function recordLinked(audit: AuditSink) {
  const request = currentAuthRequest();
  if (!request) return;
  request.linked = true;
  await audit.record({ type: "google.linked", client: request.client });
}
