import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../../auth/auth.ts";
import { LanguageSchema } from "../account/schemas.ts";

export const SetupCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .meta({ description: "The code from the API's log, e.g. 7K4F-Q9X2" });

export const SetupCodeCheckSchema = z
  .object({ code: SetupCodeSchema })
  .meta({ id: "SetupCodeCheck" });

/** Everything the first setup needs: the code and the User. */
export const SetupInputSchema = z
  .object({
    code: SetupCodeSchema,
    name: z.string().trim().min(1).max(100),
    username: z
      .string()
      .trim()
      .min(3)
      .max(30)
      .regex(/^[a-zA-Z0-9_.]+$/)
      .meta({ description: "Letters, digits, `_` and `.`; signing in ignores the case" }),
    email: z.email().trim().toLowerCase(),
    password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
    language: LanguageSchema,
  })
  .meta({ id: "Setup" });

export type SetupInput = z.infer<typeof SetupInputSchema>;

export const SetupStateSchema = z
  .object({ open: z.boolean().meta({ description: "Whether the first setup can still be done" }) })
  .meta({ id: "SetupState" });

/** Where the verification mail went, for the "check your inbox" step. */
export const SetupResultSchema = z.object({ email: z.string() }).meta({ id: "SetupResult" });

export type SetupCodeDocument = { _id: "setup-code"; hash: string; createdAt: Date };
