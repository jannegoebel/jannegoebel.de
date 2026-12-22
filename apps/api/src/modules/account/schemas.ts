import { z } from "zod";
import { PASSWORD_MAX_LENGTH } from "../../auth/auth.ts";
import { LANGUAGES } from "../../i18n/languages.ts";
import { DeviceSchema } from "../audit/schemas.ts";

export const LanguageSchema = z
  .enum(LANGUAGES)
  .meta({ id: "Language", description: "Of the dashboard and the mails" });

export const MeSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    username: z.string(),
    email: z.email(),
    language: LanguageSchema,
    secondFactor: z.boolean().meta({ description: "Whether a code by email follows the password" }),
    password: z
      .object({ changedAt: z.iso.datetime() })
      .nullable()
      .meta({ description: "Null without a password" }),
    google: z
      .object({
        linkedAt: z.iso.datetime().nullable().meta({ description: "Null while not linked" }),
      })
      .nullable()
      .meta({ description: "Null when the server has no Google client" }),
  })
  .meta({ id: "Me", description: "The signed-in User" });

export const MeUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    language: LanguageSchema.optional(),
  })
  .meta({ id: "MeUpdate", description: "Fields left out stay as they are" });

export const AccountSessionSchema = z
  .object({
    id: z.string(),
    current: z.boolean().meta({ description: "The session of this request" }),
    device: DeviceSchema,
    network: z.string().nullable().meta({
      description: "Shortened address it signed in from: /24 for IPv4, /48 for IPv6",
      example: "203.0.113.0/24",
    }),
    signedInAt: z.iso.datetime(),
    lastActiveAt: z.iso.datetime().meta({ description: "Accurate to five minutes" }),
  })
  .meta({ id: "AccountSession", description: "Where the User is signed in; never its token" });

export const AccountSessionListSchema = z.array(AccountSessionSchema).meta({
  id: "AccountSessionList",
  description: "The current session first, then by last activity",
});

export const EndedSessionsSchema = z
  .object({ ended: z.number().int().min(0) })
  .meta({ id: "EndedSessions" });

export const SignInMethodsSchema = z
  .object({
    google: z.boolean().meta({ description: "Whether signing in with Google can work" }),
  })
  .meta({ id: "SignInMethods", description: "Ways to sign in besides password and magic link" });

export const EmailVerificationSchema = z
  .object({
    token: z.string().min(1).max(4096).meta({ description: "From the link in the mail" }),
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .meta({ id: "EmailVerification" });

export const SessionParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{24}$/),
});

export type Me = z.infer<typeof MeSchema>;
export type MeUpdate = z.infer<typeof MeUpdateSchema>;
export type AccountSession = z.infer<typeof AccountSessionSchema>;
