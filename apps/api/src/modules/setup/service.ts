import type { FastifyBaseLogger } from "fastify";
import { type Db, MongoServerError, ObjectId } from "mongodb";
import type { Auth } from "../../auth/auth.ts";
import { generateSetupCode, hashSetupCode, setupCodeMatches } from "./code.ts";
import { SetupError } from "./errors.ts";
import type { SetupCodeDocument, SetupInput } from "./schemas.ts";

const CODE_ID = "setup-code";
const DUPLICATE_KEY = 11000;

export type SetupDependencies = {
  database: Db;
  auth: Auth;
  log: FastifyBaseLogger;
};

export function createSetupService({ database, auth, log }: SetupDependencies) {
  const codes = database.collection<SetupCodeDocument>("setup");
  const users = database.collection("user");

  const isOpen = async () => (await users.countDocuments({}, { limit: 1 })) === 0;

  async function checkCode(code: string) {
    if (!(await isOpen())) throw SetupError("setup_done");
    const stored = await codes.findOne({ _id: CODE_ID });
    if (!stored || !setupCodeMatches(code, stored.hash)) throw SetupError("setup_code_invalid");
  }

  return {
    isOpen,
    checkCode,

    /**
     * Runs on every start: while setup is open, a fresh code goes into the log and replaces the
     * last one. Only its hash is stored. Once setup is done, there is no code.
     */
    prepareCode: async (): Promise<string | null> => {
      if (!(await isOpen())) {
        await codes.deleteOne({ _id: CODE_ID });
        return null;
      }
      const code = generateSetupCode();
      await codes.replaceOne(
        { _id: CODE_ID },
        { hash: hashSetupCode(code), createdAt: new Date() },
        { upsert: true },
      );
      // A warning, so it shows even where only warnings are logged: someone has to act on it.
      log.warn({ setupCode: code }, "setup_open");
      return code;
    },

    /**
     * Creates the one User and sends the verification mail. Of two setups at the same time, the
     * unique index lets one win. A failure leaves nothing behind, so setup can be tried again.
     */
    run: async ({ code, password, username, ...profile }: SetupInput) => {
      await checkCode(code);
      const context = await auth.$context;
      // Hashing takes a while, so it happens before anything is written.
      const hash = await context.password.hash(password);

      const user = await context.internalAdapter
        .createUser(
          {
            ...profile,
            username: username.toLowerCase(),
            displayUsername: username,
            emailVerified: false,
          },
          { method: "email-password" },
        )
        .catch((error: unknown) => {
          if (error instanceof MongoServerError && error.code === DUPLICATE_KEY) {
            throw SetupError("setup_done", { cause: error });
          }
          throw error;
        });
      try {
        await context.internalAdapter.linkAccount({
          userId: user.id,
          providerId: "credential",
          accountId: user.id,
          password: hash,
        });
      } catch (error) {
        await users.deleteOne({ _id: new ObjectId(user.id) });
        throw error;
      }

      await codes.deleteOne({ _id: CODE_ID });
      await auth.api.sendVerificationEmail({ body: { email: profile.email } });
      return { email: profile.email };
    },
  };
}

export type SetupService = ReturnType<typeof createSetupService>;
