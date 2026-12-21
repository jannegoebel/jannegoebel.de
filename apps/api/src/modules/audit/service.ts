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

export function createAuditService(database: Db, log: FastifyBaseLogger) {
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
      try {
        await events.insertOne({
          _id: new ObjectId(),
          at: new Date(),
          type,
          outcome,
          method,
          device: client ? describeDevice(client.userAgent) : null,
          network: client ? shortenAddress(client.ip) : null,
        });
      } catch (err) {
        log.error({ err, type, outcome }, "audit_event_lost");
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
      const page = found.slice(0, limit).map(({ _id, at, ...event }) => ({
        id: _id.toHexString(),
        at: at.toISOString(),
        ...event,
      }));
      return { events: page, next: found.length > limit ? page.at(-1)!.id : null };
    },
  };
}

export type AuditService = ReturnType<typeof createAuditService>;
