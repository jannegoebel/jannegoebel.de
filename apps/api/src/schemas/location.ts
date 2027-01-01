import { z } from "zod";

const part = (max: number) => z.string().trim().min(1).max(max).nullable();

/**
 * A place as a snapshot, from the location search or entered by hand. Only `label` and
 * `coordinates` are always there: a lake or a mountain often has neither a street nor a city.
 */
export const LocationSchema = z
  .strictObject({
    label: z
      .string()
      .trim()
      .min(1, "required")
      .max(300)
      .meta({ description: "The name alone, or the street with its number: `Zugspitze`" }),
    street: part(300).meta({ description: "With house number" }),
    postcode: part(100),
    city: part(300),
    countryCode: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable()
      .meta({ description: "ISO 3166-1 alpha-2, `DE`" }),
    coordinates: z.strictObject({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }),
    providerId: z
      .string()
      .regex(/^osm:[NWR]\d{1,20}$/)
      .nullable()
      .meta({ description: "The hit it came from, `osm:N27384190`; null when entered by hand" }),
  })
  .meta({ id: "Location" });
export type Location = z.infer<typeof LocationSchema>;

/** The same for Consumers, who do not need to know where it came from. */
export const PublicLocationSchema = z
  .object(LocationSchema.shape)
  .omit({ providerId: true })
  .meta({ id: "PublicLocation" });
export type PublicLocation = z.infer<typeof PublicLocationSchema>;
