import { useTranslation } from "react-i18next";
import type {
  AuditEvent,
  AuditEventType,
  AuditOutcome,
  SignInMethod,
} from "@/lib/api/internal/types.gen.ts";
import { useDeviceName } from "../account/device-name.ts";

/** Every kind of event the API knows; the type check fails when it names a new one. */
const KNOWN_TYPES: Record<AuditEventType, true> = {
  "setup.completed": true,
  "email.verified": true,
  sign_in: true,
  "sign_in.new_device": true,
  sign_out: true,
  "session.revoked": true,
  "link.requested": true,
  "password.changed": true,
  "password.reset_requested": true,
  "password.reset": true,
  "second_factor.enabled": true,
  "second_factor.disabled": true,
  "google.linked": true,
  "google.unlinked": true,
  "user.recovered": true,
  "api_key.created": true,
  "api_key.revoked": true,
  "collection.created": true,
  "collection.updated": true,
  "collection.deleted": true,
  "navigation.updated": true,
  "page.published": true,
  "page.unpublished": true,
  "page.deleted": true,
  "page.restored": true,
  "resume_entry.deleted": true,
  "contact_method.deleted": true,
  "profile_image.deleted": true,
  "landmark.deleted": true,
  "quiz_question.deleted": true,
  "quiz.imported": true,
  "legal_page.published": true,
};

export const AUDIT_EVENT_TYPES = Object.keys(KNOWN_TYPES) as AuditEventType[];
export const AUDIT_OUTCOMES: AuditOutcome[] = ["succeeded", "failed"];

export function isAuditEventType(value: unknown): value is AuditEventType {
  return typeof value === "string" && Object.hasOwn(KNOWN_TYPES, value);
}

export function isAuditOutcome(value: unknown): value is AuditOutcome {
  return AUDIT_OUTCOMES.includes(value as AuditOutcome);
}

/** i18next separates keys with dots, so the texts use underscores instead. */
type EventKey = AuditEventType extends infer T
  ? T extends `${infer A}.${infer B}`
    ? `${A}_${B}`
    : T
  : never;

const eventKey = (type: AuditEventType) => type.replace(".", "_") as EventKey;

/** Texts of one event: what happened as it turned out, and the details in the order of the table. */
export function useEventText() {
  const { t } = useTranslation();
  const deviceName = useDeviceName();
  return {
    /** "Angemeldet", or "Anmeldung fehlgeschlagen" when it failed. */
    title: (type: AuditEventType, outcome: AuditOutcome = "succeeded") =>
      t(`auditLog.events.${eventKey(type)}.${outcome}`),
    outcome: (outcome: AuditOutcome) => t(`auditLog.outcomes.${outcome}`),
    method: (method: SignInMethod | null) => (method ? t(`auditLog.methods.${method}`) : null),
    /** What the server did by itself, e.g. a recovery by script, has no browser. */
    device: (device: AuditEvent["device"]) => (device ? deviceName(device) : t("auditLog.server")),
  };
}
