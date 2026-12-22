import { z } from "zod";
import type { Application } from "../../app.ts";

export type RecoveryResult = {
  /** Sessions that ended. */
  sessions: number;
  /** Where the account's mails go now. */
  email: string;
  /** Whether a mail to confirm the address went out. */
  verificationSent: boolean;
};

/**
 * Lets the User back in when mail does not reach them: switches the second factor off, ends every
 * session and voids open links, codes and trusted devices. With `email`, the account moves to a new
 * address, which is unconfirmed until its link and the password confirm it. Only for someone with a
 * shell on the server.
 */
export async function recoverUser(
  app: Application,
  options: { email?: string } = {},
): Promise<RecoveryResult> {
  const email = options.email === undefined ? undefined : z.email().parse(options.email.trim());
  const database = app.mongo.database;
  const users = database.collection("user");
  const user = await users.findOne();
  if (!user) throw new Error("There is no User yet; the first setup creates one.");

  await users.updateOne(
    { _id: user._id },
    {
      $set: {
        twoFactorEnabled: false,
        updatedAt: new Date(),
        ...(email && { email: email.toLowerCase(), emailVerified: false }),
      },
    },
  );
  await database.collection("twoFactor").deleteMany({ userId: user._id });
  const { deletedCount: sessions } = await database
    .collection("session")
    .deleteMany({ userId: user._id });
  // Links, codes and trusted devices; a new address must not wait for the limit per recipient.
  await database.collection("verification").deleteMany({});
  await app.redis.del(
    `mail-recipient-limit:${user._id.toHexString()}:spacing`,
    `mail-recipient-limit:${user._id.toHexString()}:hourly`,
  );
  await app.audit.record({ type: "user.recovered" });

  if (email) await app.auth.api.sendVerificationEmail({ body: { email } });
  return { sessions, email: email?.toLowerCase() ?? user.email, verificationSent: Boolean(email) };
}
