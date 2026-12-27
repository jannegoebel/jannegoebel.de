import { fromNodeHeaders } from "better-auth/node";
import type { FastifyInstance } from "fastify";
import { ObjectId } from "mongodb";
import type { Authenticate } from "../http/access.ts";
import type { AuthUser } from "./auth.ts";

/** How often the last activity of a session is written down; more often would write on every request. */
export const ACTIVITY_INTERVAL_MS = 5 * 60_000;

/**
 * Reads the session behind the cookie on every request, so ending a session applies at once.
 * better-auth renews a session once a day; the renewed cookie goes back with the answer.
 */
export function authenticateBySession(app: FastifyInstance): Authenticate {
  return async (request, reply) => {
    const { headers, response } = await app.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    const cookies = headers.getSetCookie();
    if (cookies.length > 0) reply.header("set-cookie", cookies);
    if (!response) return null;

    const { id, lastActiveAt } = response.session;
    if (Date.now() - new Date(lastActiveAt).getTime() >= ACTIVITY_INTERVAL_MS) {
      await app.mongo.database
        .collection("session")
        .updateOne({ _id: new ObjectId(id) }, { $set: { lastActiveAt: new Date() } });
    }
    const { id: userId, language } = response.user as AuthUser;
    return { userId, sessionId: id, language };
  };
}
