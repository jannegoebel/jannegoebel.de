import type { FastifyBaseLogger } from "fastify";
import { type Db, type Filter, ObjectId } from "mongodb";
import { describeDevice, shortenAddress } from "./client.ts";
import type { AuditEvent, AuditEventDocument, AuditEventPage, AuditEventQuery } from "./schemas.ts";

const COLLECTION = "audit-events";
const KEEP_SECONDS = 365 * 24 * 60 * 60;

export type AuditRecord = Pick<AuditEvent, "type"> &
  Partial<Pick<AuditEvent, "outcome" | "method">> & {
    /** Who asked for it; left out for what the server does by itself. */
    client?: { ip: string; userAgent?: string };
  };

/** Told of every event once it is stored, e.g. to send alerts. */
export type AuditListener = (event: AuditEvent) => Promise<void>;

export function createAuditService(
  database: Db,
  log: FastifyBaseLogger,
  onRecorded?: AuditListener,
) {
  const events = database.collection<AuditEventDocument>(COLLECTION);

  return {
    prepare: async () => {
      await events.createIndexes([
        // MongoDB deletes each event a year after it happened.
        { key: { at: 1 }, expireAfterSeconds: KEEP_SECONDS },
        { key: { type: 1, _id: -1 } },
      ]);
    },

    /**
     * Writes down what happened. It never fails: signing in must work even if the log does not,
     * so a lost event only goes to the server's log.
     */
    record: async ({ type, outcome = "succeeded", method = null, client }: AuditRecord) => {
      const document: AuditEventDocument = {
        _id: new ObjectId(),
        at: new Date(),
        type,
        outcome,
        method,
        device: client ? describeDevice(client.userAgent) : null,
        network: client ? shortenAddress(client.ip) : null,
      };
      try {
        await events.insertOne(document);
      } catch (err) {
        return log.error({ err, type, outcome }, "audit_event_lost");
      }
      try {
        await onRecorded?.(toEvent(document));
      } catch (err) {
        log.error({ err, type, outcome }, "audit_listener_failed");
      }
    },

    /** Newest first. IDs start with the time, so they put the events in order. */
    list: async ({ type, outcome, before, limit }: AuditEventQuery): Promise<AuditEventPage> => {
      const filter: Filter<AuditEventDocument> = {
        ...(type && { type }),
        ...(outcome && { outcome }),
        ...(before && { _id: { $lt: new ObjectId(before) } }),
      };
      // One more than asked for tells whether there is another page.
      const found = await events
        .find(filter)
        .sort({ _id: -1 })
        .limit(limit + 1)
        .toArray();
      const page = found.slice(0, limit).map(toEvent);
      return { events: page, next: found.length > limit ? page.at(-1)!.id : null };
    },
  };
}

/** An event as the API shows it. */
function toEvent({ _id, at, ...event }: AuditEventDocument): AuditEvent {
  return { id: _id.toHexString(), at: at.toISOString(), ...event };
}

export type AuditService = ReturnType<typeof createAuditService>;
