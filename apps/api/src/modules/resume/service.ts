import { type ClientSession, ObjectId } from "mongodb";
import type { Transaction } from "../../infrastructure/transaction.ts";
import { type Image, toPublicImage } from "../../schemas/image.ts";
import type { UploadsService } from "../uploads/service.ts";
import { ResumeError } from "./errors.ts";
import type { ResumeRepository } from "./repository.ts";
import {
  type PublicResume,
  type ResumeEntry,
  type ResumeEntryDocument,
  type ResumeEntryInput,
  resumeEntryRef,
} from "./schemas.ts";

export type ResumeDependencies = {
  transaction: Transaction;
  entries: ResumeRepository;
  uploads: Pick<UploadsService, "sync" | "dropRef" | "images">;
};

function parseId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) throw ResumeError("resume_entry_not_found");
  return new ObjectId(id);
}

/** Later than any month: what goes on ends last. */
const ONGOING = "9999-12";

/** Newest first, by start; of two that began together the one that lasts longer. */
function newestFirst(a: ResumeEntryDocument, b: ResumeEntryDocument): number {
  return (
    b.start.localeCompare(a.start) ||
    (b.end ?? ONGOING).localeCompare(a.end ?? ONGOING) ||
    b.createdAt.getTime() - a.createdAt.getTime()
  );
}

function toEntry(document: ResumeEntryDocument, logos: Map<string, Image>): ResumeEntry {
  const { _id, logo, createdAt, updatedAt, ...entry } = document;
  return {
    id: _id.toHexString(),
    ...entry,
    logo: (logo && logos.get(logo)) || null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export function createResumeService({ transaction, entries, uploads }: ResumeDependencies) {
  const logosOf = (documents: ResumeEntryDocument[]) =>
    uploads.images(documents.flatMap(({ logo }) => logo ?? []));

  async function list(): Promise<ResumeEntry[]> {
    const documents = (await entries.list()).toSorted(newestFirst);
    const logos = await logosOf(documents);
    return documents.map((document) => toEntry(document, logos));
  }

  const syncLogo = (id: ObjectId, { logo }: ResumeEntryInput, session: ClientSession) =>
    uploads.sync(resumeEntryRef(id), logo ? [logo] : [], { session, purpose: "logo" });

  return {
    list,

    async create(input: ResumeEntryInput): Promise<ResumeEntry> {
      const now = new Date();
      const document: ResumeEntryDocument = {
        _id: new ObjectId(),
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      await transaction(async (session) => {
        await entries.insert(document, session);
        await syncLogo(document._id, input, session);
      });
      return toEntry(document, await logosOf([document]));
    },

    /** Replaces an entry; a logo it no longer has is released. */
    async update(id: string, input: ResumeEntryInput): Promise<ResumeEntry> {
      const _id = parseId(id);
      const document = await transaction(async (session) => {
        const updated = await entries.update(_id, input, session);
        if (!updated) throw ResumeError("resume_entry_not_found");
        await syncLogo(_id, input, session);
        return updated;
      });
      return toEntry(document, await logosOf([document]));
    },

    async delete(id: string): Promise<void> {
      const _id = parseId(id);
      await transaction(async (session) => {
        if (!(await entries.delete(_id, session))) throw ResumeError("resume_entry_not_found");
        await uploads.dropRef(resumeEntryRef(_id), { session });
      });
    },

    /** What the website shows: the same entries, without what only the dashboard needs. */
    async public(): Promise<PublicResume> {
      return {
        entries: (await list()).map(
          ({ createdAt: _createdAt, updatedAt: _updatedAt, logo, ...entry }) => ({
            ...entry,
            logo: logo && toPublicImage(logo),
          }),
        ),
      };
    },
  };
}

export type ResumeService = ReturnType<typeof createResumeService>;
