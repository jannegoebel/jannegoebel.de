import { createHash } from "node:crypto";
import type { Redis } from "ioredis";
import type { Language } from "../../i18n/languages.ts";
import type { Throttle } from "../../infrastructure/throttle.ts";
import type { Location } from "../../schemas/location.ts";
import { LocationError } from "./errors.ts";
import type { PhotonSearch } from "./photon.ts";

const CACHE_SECONDS = 24 * 60 * 60;

export type LocationsDependencies = { redis: Redis; search: PhotonSearch; throttle: Throttle };

/** Hashed, because a search can be someone's home address. */
function cacheKey(query: string, language: Language): string {
  return `locations:${language}:${createHash("sha256").update(query).digest("hex")}`;
}

export function createLocationsService({ redis, search, throttle }: LocationsDependencies) {
  return {
    /** Places matching the text, best first, or `location_search_unavailable`. */
    async search(text: string, language: Language): Promise<Location[]> {
      const query = text.trim().replace(/\s+/g, " ").toLowerCase();
      const key = cacheKey(query, language);
      const cached = await redis.get(key);
      if (cached) return JSON.parse(cached) as Location[];

      if (!(await throttle.wait())) {
        throw LocationError("location_search_unavailable", {
          cause: new Error("Too many searches are waiting"),
        });
      }
      let locations: Location[];
      try {
        locations = await search(query, language);
      } catch (cause) {
        throw LocationError("location_search_unavailable", { cause });
      }
      await redis.set(key, JSON.stringify(locations), "EX", CACHE_SECONDS);
      return locations;
    },
  };
}

export type LocationsService = ReturnType<typeof createLocationsService>;
