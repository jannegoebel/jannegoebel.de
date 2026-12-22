import { randomBytes } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import type { AuditRecord } from "../modules/audit/service.ts";
import { DEVICE_SECONDS, type DeviceRegistry, deviceCookie } from "./devices.ts";
import { currentAuthRequest } from "./request.ts";

export type AuditSink = { record: (event: AuditRecord) => Promise<void> };

/**
 * Writes down what a request to better-auth did. It is a plugin, added last, so it sees the answer
 * after every other plugin, e.g. that a password still needs a code. Calls from the server itself
 * are not written down.
 */
export function auditTrail(audit: AuditSink, devices: DeviceRegistry): BetterAuthPlugin {
  async function record(event: Omit<AuditRecord, "client">) {
    const request = currentAuthRequest();
    if (request) await audit.record({ ...event, client: request.client });
  }

  type Context = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];
  const DEVICE_ID = /^[A-Za-z0-9_-]{32}$/;

  /**
   * Records a sign-in: when it worked, there is a new session, even if the answer is a redirect.
   * The device keeps its ID in a cookie of its own for a year; every sign-in renews it. The proxy
   * sets it, because better-auth drops cookies from hooks on redirects.
   */
  async function signIn(context: Context, method: NonNullable<AuditRecord["method"]>) {
    const session = context.context.newSession;
    if (!session) return record({ type: "sign_in", outcome: "failed", method });

    const { name, attributes } = context.context.createAuthCookie("device", {
      maxAge: DEVICE_SECONDS,
    });
    const existing = context.getCookie(name);
    const deviceId =
      existing && DEVICE_ID.test(existing) ? existing : randomBytes(24).toString("base64url");
    currentAuthRequest()?.cookies.push(deviceCookie(name, deviceId, attributes.secure === true));
    const seen = await devices.remember(session.user.id, deviceId);
    const type = seen === "new" ? "sign_in.new_device" : "sign_in";
    return record({ type, outcome: "succeeded", method });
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
                return signIn(context, "password");
              case "/two-factor/verify-otp":
                return signIn(context, "password_and_code");
              case "/magic-link/verify":
                return signIn(context, "magic_link");
              case "/callback/:id":
                // Linking is recorded when the account is created. Both ways end in a redirect.
                if (request?.linked) return;
                return signIn(context, "google");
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
