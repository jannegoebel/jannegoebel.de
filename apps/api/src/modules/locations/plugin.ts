import fastifyPlugin from "fastify-plugin";
import { createThrottle } from "../../infrastructure/throttle.ts";
import { createPhotonSearch } from "./photon.ts";
import { createLocationsService, type LocationsService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    locations: LocationsService;
  }
}

const TIMEOUT_MS = 3_000;
/** Photon's public server asks for fair use: one search per second, across every instance. */
const THROTTLE = { key: "throttle:photon", intervalMs: 1_000, maxWaitMs: 2_000 };

/** The location search of landmarks, answered by Photon (OpenStreetMap). */
export const locationsPlugin = fastifyPlugin(
  async (app, { photonUrl }: { photonUrl: string }) => {
    app.decorate(
      "locations",
      createLocationsService({
        redis: app.redis,
        search: createPhotonSearch({ url: photonUrl, timeoutMs: TIMEOUT_MS }),
        throttle: createThrottle(app.redis, THROTTLE),
      }),
    );
  },
  { name: "locations", dependencies: ["redis"] },
);
