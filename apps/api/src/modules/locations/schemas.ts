import { z } from "zod";

export const LocationQuerySchema = z.object({
  search: z.string().trim().min(3).max(100).meta({ description: "A name or an address" }),
});
