import type { ObjectId } from "mongodb";
import { z } from "zod";
import { BROWSERS, SYSTEMS } from "./client.ts";

/** What can happen, named after what it happened to. A new kind needs a text in the dashboard. */
export const AUDIT_EVENT_TYPES = [
  "setup.completed",
  "email.verified",
  "sign_in",
  "sign_in.new_device",
  "sign_out",
  "session.revoked",
  "link.requested",
  "password.changed",
  "password.reset_requested",
  "password.reset",
  "second_factor.enabled",
  "second_factor.disabled",
  "google.linked",
  "google.unlinked",
  "user.recovered",
  "api_key.created",
  "api_key.revoked",
  "collection.created",
  "collection.updated",
  "collection.deleted",
  "navigation.updated",
  "page.published",
  "page.unpublished",
  "page.deleted",
  "page.restored",
  "resume_entry.deleted",
  "contact_method.deleted",
  "profile_image.deleted",
  "landmark.deleted",
  "quiz_question.deleted",
  "quiz.imported",
  "legal_page.published",
] as const;

/** How someone signed in, or tried to. */
export const SIGN_IN_METHODS = ["password", "password_and_code", "magic_link", "google"] as const;

const AuditEventTypeSchema = z
  .enum(AUDIT_EVENT_TYPES)
  .meta({ id: "AuditEventType", description: "What happened" });

const AuditOutcomeSchema = z.enum(["succeeded", "failed"]).meta({ id: "AuditOutcome" });

const SignInMethodSchema = z
  .enum(SIGN_IN_METHODS)
  .meta({ id: "SignInMethod", description: "How someone signed in, or tried to" });

/** A browser and system by name; also used for sessions. */
export const DeviceSchema = z
  .object({
    browser: z.enum(BROWSERS).nullable().meta({ description: "Null when unknown" }),
    system: z.enum(SYSTEMS).nullable().meta({ description: "Null when unknown" }),
  })
  .meta({ id: "Device" });

export const AuditEventSchema = z
  .object({
    id: z.string(),
    at: z.iso.datetime(),
    type: AuditEventTypeSchema,
    outcome: AuditOutcomeSchema,
    method: SignInMethodSchema.nullable(),
    device: DeviceSchema.nullable().meta({
      description: "Null when no browser was involved, e.g. for a script on the server",
    }),
    network: z.string().nullable().meta({
      description: "Shortened address: /24 for IPv4, /48 for IPv6",
      example: "203.0.113.0/24",
    }),
  })
  .meta({ id: "AuditEvent" });

export const AuditEventPageSchema = z
  .object({
    events: z.array(AuditEventSchema).meta({ description: "Newest first" }),
    next: z
      .string()
      .nullable()
      .meta({ description: "`before` for the next page; null at the end" }),
  })
  .meta({ id: "AuditEventPage" });

export const AuditEventQuerySchema = z.object({
  type: AuditEventTypeSchema.optional(),
  outcome: AuditOutcomeSchema.optional(),
  before: z
    .string()
    .regex(/^[0-9a-f]{24}$/)
    .optional()
    .meta({ description: "Only events older than this one; `next` of the previous page" }),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type AuditEventPage = z.infer<typeof AuditEventPageSchema>;
export type AuditEventQuery = z.infer<typeof AuditEventQuerySchema>;

export type AuditEventDocument = Omit<AuditEvent, "id" | "at"> & { _id: ObjectId; at: Date };
