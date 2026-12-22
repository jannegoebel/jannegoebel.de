import fastifyPlugin from "fastify-plugin";
import { createRateLimiter } from "../infrastructure/rate-limit.ts";
import { type Auth, AUTH_RATE_LIMIT_PREFIX, type AuthDependencies, createAuth } from "./auth.ts";
import { createDeviceRegistry } from "./devices.ts";
import { googleProvider } from "./google.ts";
import { createAuthIndexes } from "./indexes.ts";
import { createRecipientLimit } from "./recipient-limit.ts";

declare module "fastify" {
  interface FastifyInstance {
    auth: Auth;
    /** Whether the server has a Google client. */
    googleSignIn: boolean;
  }
}

export type AuthPluginOptions = {
  environment: AuthDependencies["environment"];
  connect: boolean;
};

function notAvailable(): never {
  throw new Error("Auth is not available without infrastructure");
}

/** Stands in when the app is built without infrastructure, i.e. for the OpenAPI export. */
const unavailable = {
  get handler() {
    return notAvailable();
  },
  get api() {
    return notAvailable();
  },
  get $context() {
    return notAvailable();
  },
} as unknown as Auth;

/** better-auth over the app's MongoDB, Redis, mail and audit log. */
export const authPlugin = fastifyPlugin(
  async (app, { environment, connect }: AuthPluginOptions) => {
    app.decorate("googleSignIn", googleProvider(environment) !== null);
    if (!connect) {
      app.decorate("auth", unavailable);
      return;
    }

    const devices = createDeviceRegistry(app.mongo.database);
    const auth = createAuth({
      environment,
      database: app.mongo.database,
      client: app.mongo.client,
      limiter: createRateLimiter(app.redis, AUTH_RATE_LIMIT_PREFIX),
      recipients: createRecipientLimit(createRateLimiter(app.redis, "mail-recipient-limit")),
      mail: app.mail,
      audit: app.audit,
      devices,
      logger: app.log,
    });
    // Creating better-auth starts its index builds; the start waits until they are done.
    await auth.$context;
    await createAuthIndexes(app.mongo.database);
    await devices.prepare();
    app.decorate("auth", auth);
  },
  { name: "auth", dependencies: ["database", "redis", "mail", "audit"] },
);
