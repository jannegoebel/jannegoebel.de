import { fromNodeHeaders } from "better-auth/node";
import type { FastifyPluginAsync } from "fastify";
import { CoreError } from "../errors/core-errors.ts";
import { CLIENT_IP_HEADER } from "./auth.ts";
import { type AuthRequest, runAuthRequest } from "./request.ts";

/**
 * The parts of better-auth the dashboard uses. Every other path answers 404, so an update of
 * better-auth cannot open a new way in unnoticed. Sessions, the profile and confirming the address
 * have their own routes.
 */
export const AUTH_ENDPOINTS = new Set([
  "GET /get-session",
  "POST /sign-out",
  "POST /sign-in/email",
  "POST /sign-in/username",
  "POST /sign-in/magic-link",
  "GET /magic-link/verify",
  "POST /send-verification-email",
  "POST /request-password-reset",
  "POST /reset-password",
  "POST /change-password",
  "POST /two-factor/enable",
  "POST /two-factor/disable",
  "POST /two-factor/send-otp",
  "POST /two-factor/verify-otp",
  "POST /sign-in/social",
  "GET /callback/google",
  "POST /link-social",
  "POST /unlink-account",
]);

/**
 * The session token is in an `HttpOnly` cookie, where scripts cannot read it. better-auth also
 * puts it into some answers; there it is removed.
 */
function withoutSessionToken(body: unknown): unknown {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return body;
  const { token: _token, ...rest } = body as Record<string, unknown>;
  if (rest.session !== null && typeof rest.session === "object") {
    const { token: _sessionToken, ...session } = rest.session as Record<string, unknown>;
    rest.session = session;
  }
  return rest;
}

/** The reason in a redirect after a failed link, such as `INVALID_TOKEN`. */
function linkFailure(response: Response): string | null {
  const location = response.headers.get("location");
  return location && new URL(location).searchParams.get("error");
}

/**
 * Hands `/internal/v1/auth/*` to better-auth. Hidden from the OpenAPI document; the dashboard uses
 * better-auth's own client for these flows.
 */
export const authRoutes: FastifyPluginAsync<{ serverUrl: string }> = async (app, { serverUrl }) => {
  app.route({
    method: ["GET", "POST"],
    url: "/*",
    config: { access: "anonymous" },
    schema: { hide: true },
    handler: async (request, reply) => {
      const path = (request.params as { "*": string })["*"];
      if (!AUTH_ENDPOINTS.has(`${request.method} /${path}`)) throw CoreError("not_found");

      const headers = fromNodeHeaders(request.headers);
      // Rate limits count per IP. Fastify resolved it, honouring TRUST_PROXY.
      headers.set(CLIENT_IP_HEADER, request.ip);

      const authRequest: AuthRequest = {
        client: { ip: request.ip, userAgent: request.headers["user-agent"] },
        cookies: [],
      };
      const response = await runAuthRequest(authRequest, () =>
        app.auth.handler(
          new Request(new URL(request.url, serverUrl), {
            method: request.method,
            headers,
            ...(request.body != null && { body: JSON.stringify(request.body) }),
          }),
        ),
      );

      // better-auth answers a failed magic link with a redirect, meant for a link opened in the
      // browser. The dashboard verifies it with `fetch`, so it gets the reason as an error.
      const failure = path === "magic-link/verify" && linkFailure(response);
      if (failure) return reply.status(400).send({ code: failure, message: failure });

      response.headers.forEach((value, key) => {
        // Fastify sets the length of the body it sends, which may be shorter.
        if (key === "set-cookie" || key === "content-length") return;
        reply.header(key, value);
      });
      const cookies = [...response.headers.getSetCookie(), ...authRequest.cookies];
      if (cookies.length > 0) reply.header("set-cookie", cookies);
      // The standard header, too, which the dashboard reads for every `rate_limited`.
      const retryAfter = response.headers.get("x-retry-after");
      if (retryAfter) reply.header("retry-after", retryAfter);

      const text = await response.text();
      const json = response.headers.get("content-type")?.includes("application/json");
      return reply
        .status(response.status)
        .send(json && text ? JSON.stringify(withoutSessionToken(JSON.parse(text))) : text);
    },
  });
};
