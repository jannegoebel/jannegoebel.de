import { isAPIError } from "better-auth/api";
import { type Db, ObjectId } from "mongodb";
import type { Auth } from "../../auth/auth.ts";
import { CoreError } from "../../errors/core-errors.ts";
import type { Language } from "../../i18n/languages.ts";
import { describeDevice, shortenAddress } from "../audit/client.ts";
import { AccountError } from "./errors.ts";
import type { AccountSession, Me, MeUpdate } from "./schemas.ts";

/** better-auth's collections as stored, as far as the account needs them. */
type UserDocument = {
  _id: ObjectId;
  name: string;
  username: string;
  email: string;
  language: Language;
  twoFactorEnabled?: boolean | null;
  updatedAt: Date;
};
type AccountDocument = {
  _id: ObjectId;
  userId: ObjectId;
  providerId: string;
  password?: string | null;
  createdAt: Date;
  updatedAt: Date;
};
type SessionDocument = {
  _id: ObjectId;
  userId: ObjectId;
  expiresAt: Date;
  createdAt: Date;
  lastActiveAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
};

/**
 * The User's profile and sessions, read from and written to better-auth's collections. better-auth's
 * own routes for this are closed: they need a fresh sign-in for the list and hand out tokens.
 */
export type AccountOptions = {
  /** Whether the server has a Google client; without one, Google is not offered. */
  google: boolean;
};

export function createAccountService(database: Db, auth: Auth, options: AccountOptions) {
  const users = database.collection<UserDocument>("user");
  const accounts = database.collection<AccountDocument>("account");
  const sessions = database.collection<SessionDocument>("session");

  async function me(userId: string): Promise<Me> {
    const _id = new ObjectId(userId);
    const [user, linked] = await Promise.all([
      users.findOne({ _id }),
      accounts.find({ userId: _id }).toArray(),
    ]);
    // A session ends with its User, so the access check has already failed without one.
    /* c8 ignore next */
    if (!user) throw CoreError("unauthorized");

    const credential = linked.find(({ providerId }) => providerId === "credential");
    const google = linked.find(({ providerId }) => providerId === "google");
    return {
      id: userId,
      name: user.name,
      username: user.username,
      email: user.email,
      language: user.language,
      secondFactor: user.twoFactorEnabled === true,
      password: credential ? { changedAt: credential.updatedAt.toISOString() } : null,
      google: options.google ? { linkedAt: google?.createdAt.toISOString() ?? null } : null,
    };
  }

  return {
    me,

    /** Google only helps the sign-in page once it is configured and linked. */
    signInMethods: async () => ({
      google:
        options.google &&
        (await accounts.countDocuments({ providerId: "google" }, { limit: 1 })) > 0,
    }),

    /**
     * Confirms the address with the link from the mail and the password. The link alone is not
     * enough: had the address a typo, it went to someone else, who could then reset the password.
     */
    confirmEmail: async (token: string, password: string) => {
      const context = await auth.$context;
      const user = await users.findOne();
      const credential =
        user && (await accounts.findOne({ userId: user._id, providerId: "credential" }));
      const proven =
        credential?.password != null &&
        (await context.password.verify({ hash: credential.password, password }));
      if (!proven) throw AccountError("email_verification_failed");

      try {
        await auth.api.verifyEmail({ query: { token } });
      } catch (error) {
        // Only a bad link is the client's fault; anything else stays a server error.
        if (isAPIError(error)) throw AccountError("email_verification_failed", { cause: error });
        throw error;
      }
    },

    update: async (userId: string, changes: MeUpdate): Promise<Me> => {
      await users.updateOne(
        { _id: new ObjectId(userId) },
        { $set: { ...changes, updatedAt: new Date() } },
      );
      return me(userId);
    },

    sessions: async (userId: string, currentId: string): Promise<AccountSession[]> => {
      const found = await sessions
        .find({ userId: new ObjectId(userId), expiresAt: { $gt: new Date() } })
        .toArray();
      return found
        .map((session) => ({
          id: session._id.toHexString(),
          current: session._id.toHexString() === currentId,
          device: describeDevice(session.userAgent ?? undefined),
          network: session.ipAddress ? shortenAddress(session.ipAddress) : null,
          signedInAt: session.createdAt.toISOString(),
          lastActiveAt: session.lastActiveAt.toISOString(),
        }))
        .sort(
          (a, b) =>
            Number(b.current) - Number(a.current) || b.lastActiveAt.localeCompare(a.lastActiveAt),
        );
    },

    /** Ends one of the User's sessions; the next request with it is no longer signed in. */
    end: async (userId: string, sessionId: string) => {
      const { deletedCount } = await sessions.deleteOne({
        _id: new ObjectId(sessionId),
        userId: new ObjectId(userId),
      });
      if (deletedCount === 0) throw CoreError("not_found");
    },

    /** Ends every session but the given one; says how many. */
    endOthers: async (userId: string, keepId: string) => {
      const { deletedCount } = await sessions.deleteMany({
        userId: new ObjectId(userId),
        _id: { $ne: new ObjectId(keepId) },
      });
      return deletedCount;
    },
  };
}

export type AccountService = ReturnType<typeof createAccountService>;
