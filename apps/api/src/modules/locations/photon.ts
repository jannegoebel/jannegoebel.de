import { z } from "zod";
import type { Language } from "../../i18n/languages.ts";
import type { Location } from "../../schemas/location.ts";

export const MAX_HITS = 8;
/** More than we return, because some are dropped. */
const REQUESTED_HITS = 20;
/** Photon gets to know neither the website nor the User. */
const USER_AGENT = "location-search/1.0";

const FeatureSchema = z.object({
  properties: z.object({
    osm_type: z.enum(["N", "W", "R"]),
    osm_id: z.int().positive(),
    type: z.string().optional(),
    name: z.string().optional(),
    street: z.string().optional(),
    housenumber: z.string().optional(),
    postcode: z.string().optional(),
    city: z.string().optional(),
    // The sea has none.
    countrycode: z.string().length(2).optional(),
  }),
  geometry: z.object({
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
});

const AnswerSchema = z.object({ features: z.array(z.unknown()) });

/** A hit as a Location, or null for one without anything to call it by. */
function toLocation(feature: unknown): Location | null {
  const parsed = FeatureSchema.safeParse(feature);
  if (!parsed.success) return null;
  const { properties, geometry } = parsed.data;
  const { type, name, housenumber } = properties;

  // A town or a street found itself has its own name only in `name`.
  const city = properties.city || (type === "city" && name) || null;
  const road = properties.street || (type === "street" && name) || null;
  const street = road && [road, housenumber].filter(Boolean).join(" ");
  const label = name || street || city;
  if (!label) return null;

  const [longitude, latitude] = geometry.coordinates;
  return {
    label,
    street,
    postcode: properties.postcode || null,
    city,
    countryCode: properties.countrycode?.toUpperCase() ?? null,
    coordinates: { latitude, longitude },
    providerId: `osm:${properties.osm_type}${properties.osm_id}`,
  };
}

/**
 * OpenStreetMap has some places twice, e.g. as a building and as an address. Without a city, two
 * hits that read the same can still be two lakes, so only the same object counts as a duplicate.
 */
function withoutDuplicates(locations: Location[]): Location[] {
  const seen = new Set<string>();
  return locations.filter(({ label, street, postcode, city, countryCode, providerId }) => {
    const keys = [providerId!];
    if (city) keys.push(JSON.stringify([label, street, postcode, city, countryCode]));
    const isNew = keys.every((key) => !seen.has(key));
    for (const key of keys) seen.add(key);
    return isNew;
  });
}

export type PhotonOptions = { url: string; timeoutMs: number };

/** Searches Photon; fails when it is unreachable, too slow or answers something unexpected. */
export function createPhotonSearch({ url, timeoutMs }: PhotonOptions) {
  return async (query: string, language: Language): Promise<Location[]> => {
    const parameters = new URLSearchParams({
      q: query,
      lang: language,
      limit: String(REQUESTED_HITS),
    });
    const response = await fetch(`${url}/api?${parameters}`, {
      headers: { accept: "application/json", "user-agent": USER_AGENT },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Photon answered ${response.status}`);
    }
    const { features } = AnswerSchema.parse(await response.json());
    const locations = features.map(toLocation).filter((location) => location !== null);
    return withoutDuplicates(locations).slice(0, MAX_HITS);
  };
}

export type PhotonSearch = ReturnType<typeof createPhotonSearch>;
