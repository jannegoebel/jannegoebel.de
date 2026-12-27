import { randomBytes } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import { type ClientSession, ObjectId } from "mongodb";
import type { Image } from "../../schemas/image.ts";
import type { StorageService } from "../../storage/plugin.ts";
import { UploadError } from "./errors.ts";
import { type ImageType, purposeRules, type UploadPurpose } from "./purposes.ts";
import type { UploadsRepository } from "./repository.ts";
import type { NewUpload, Upload, UploadDocument, UploadFailure, UploadInput } from "./schemas.ts";
import {
  type ImageLimits,
  type RenderedImage,
  renderVariants,
  UnusableImageError,
} from "./variants.ts";

export type UploadsDependencies = {
  repository: UploadsRepository;
  storage: StorageService;
  /** Queues an upload for `process`; queueing it again while it waits changes nothing. */
  enqueue: (id: string) => Promise<void>;
  log: FastifyBaseLogger;
  /** Tests make them small. */
  limits?: ImageLimits;
};

const newToken = () => randomBytes(16).toString("hex");

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a released upload is kept, so restoring an older version brings it back. */
export const RELEASED_KEPT_MS = 7 * DAY_MS;
/** How long an upload may stay unused after its last step, e.g. an abandoned form. */
export const UNUSED_KEPT_MS = DAY_MS;

/** What uses uploads: a module's name and ids, e.g. `page:<id>:draft`. */
const REF = /^[a-z][a-z0-9-]*(:[A-Za-z0-9_-]+)+$/;

/**
 * Anyone may read a variant whose key they know (the bucket's policy makes `.webp` public), so
 * keys carry random parts. Originals have no extension and stay private.
 */
const originalKey = ({ _id, originalToken }: Pick<UploadDocument, "_id" | "originalToken">) =>
  `uploads/${_id.toHexString()}/original-${originalToken}`;
const variantKey = (
  { _id, variantToken }: Pick<UploadDocument, "_id" | "variantToken">,
  width: number,
) => `uploads/${_id.toHexString()}/${width}-${variantToken}.webp`;

const ogKey = ({ _id, variantToken }: Pick<UploadDocument, "_id" | "variantToken">) =>
  `uploads/${_id.toHexString()}/og-${variantToken}.jpg`;

const parseId = (id: string) =>
  ObjectId.isValid(id) && /^[0-9a-f]{24}$/.test(id) ? new ObjectId(id) : null;

export type SyncOptions = {
  session?: ClientSession;
  /** Only uploads made for this use; any other counts as not found, since its variants do not fit. */
  purpose?: UploadPurpose;
};

export function createUploadsService({
  repository,
  storage,
  enqueue,
  log,
  limits,
}: UploadsDependencies) {
  async function find(id: string): Promise<UploadDocument> {
    const _id = parseId(id);
    const upload = _id && (await repository.findById(_id));
    if (!upload) throw UploadError("upload_not_found");
    return upload;
  }

  function toImage(upload: UploadDocument): Image | null {
    const { state, variants, color } = upload;
    const largest = variants.at(-1);
    if (state !== "ready" || !largest) return null;
    return {
      id: upload._id.toHexString(),
      url: storage.publicUrl(variantKey(upload, largest.width)),
      width: largest.width,
      height: largest.height,
      color,
      variants: variants.map(({ width, height }) => ({
        width,
        height,
        url: storage.publicUrl(variantKey(upload, width)),
      })),
      og: upload.og ? storage.publicUrl(ogKey(upload)) : null,
    };
  }

  const toUpload = (upload: UploadDocument): Upload => ({
    id: upload._id.toHexString(),
    purpose: upload.purpose,
    state: upload.state,
    failure: upload.failure,
    image: toImage(upload),
  });

  async function deleteVariants(
    upload: Pick<UploadDocument, "_id" | "variantToken" | "variants" | "og">,
  ) {
    for (const { width } of upload.variants) await storage.delete(variantKey(upload, width));
    if (upload.og) await storage.delete(ogKey(upload));
  }

  /** Writes what `renderVariants` made under the upload's current token. */
  async function putVariants(
    upload: Pick<UploadDocument, "_id" | "variantToken">,
    { variants, og }: RenderedImage,
  ) {
    for (const { width, body } of variants) {
      await storage.put(variantKey(upload, width), { body, contentType: "image/webp" });
    }
    if (og) await storage.put(ogKey(upload), { body: og, contentType: "image/jpeg" });
  }

  async function deleteFiles(upload: UploadDocument) {
    await storage.delete(originalKey(upload));
    await deleteVariants(upload);
  }

  /**
   * Makes `ids` the uploads `ref` uses, in the caller's transaction: they gain the reference,
   * every other upload loses it. One left without any is released and deleted after 7 days,
   * unless a reference comes back first. Each id must be a ready upload. Only in a transaction are
   * two syncs of the same `ref` at once safe: without, both images could keep it, or neither.
   */
  async function sync(
    ref: string,
    ids: readonly string[],
    { session, purpose }: SyncOptions = {},
  ): Promise<void> {
    if (!REF.test(ref)) throw new Error(`Invalid upload reference: ${JSON.stringify(ref)}`);
    const unique = [...new Set(ids)];
    const objectIds = unique.map((id) => parseId(id));
    if (objectIds.some((id) => id === null)) throw UploadError("upload_not_found");
    const keep = objectIds as ObjectId[];

    await repository.claimRef(ref, session);
    // Checked before anything is written, so a refused call changes nothing.
    const found = keep.length > 0 ? await repository.findByIds(keep, session) : [];
    const usable = found.filter(
      (upload) => !upload.disposing && (!purpose || upload.purpose === purpose),
    );
    if (usable.length < keep.length) {
      throw UploadError("upload_not_found");
    }
    if (found.some((upload) => upload.state !== "ready")) throw UploadError("upload_not_ready");
    // Only the cleanup job claiming one in between makes it fewer; a transaction stops that.
    if (keep.length > 0 && (await repository.addRef(keep, ref, session)) < keep.length) {
      throw UploadError("upload_not_found");
    }
    await repository.removeRef(ref, keep, session);
  }

  async function fail(id: ObjectId, failure: UploadFailure) {
    // Variants written so far stay recorded, so the cleanup job deletes them too.
    await repository.transition(id, ["pending", "processing"], { state: "failed", failure });
  }

  return {
    /** Announces a file and returns where the browser may upload exactly that file. */
    async create(input: UploadInput): Promise<NewUpload> {
      const { types, maxBytes } = purposeRules(input.purpose);
      if (!types.includes(input.contentType as ImageType))
        throw UploadError("upload_type_not_allowed");
      if (input.size > maxBytes) throw UploadError("upload_too_large");

      const now = new Date();
      const document: UploadDocument = {
        _id: new ObjectId(),
        purpose: input.purpose,
        contentType: input.contentType,
        size: input.size,
        originalToken: newToken(),
        variantToken: newToken(),
        state: "pending",
        failure: null,
        variants: [],
        color: null,
        refs: [],
        usage: "unattached",
        releasedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      const { url, headers } = await storage.presignUpload(originalKey(document), input);
      await repository.insert(document);
      return { upload: toUpload(document), url, contentType: headers["content-type"] };
    },

    async get(id: string): Promise<Upload> {
      return toUpload(await find(id));
    },

    /** The uploads with these ids, each once and in their order; unknown ones are left out. */
    async list(ids: readonly string[]): Promise<Upload[]> {
      const objectIds = [...new Set(ids)].flatMap((id) => parseId(id) ?? []);
      const uploads = objectIds.length > 0 ? await repository.findByIds(objectIds) : [];
      const byId = new Map(uploads.map((upload) => [upload._id.toHexString(), upload]));
      return objectIds.flatMap((id) => {
        const upload = byId.get(id.toHexString());
        return upload ? [toUpload(upload)] : [];
      });
    },

    /** Checks that the announced file arrived and queues it; completing again changes nothing. */
    async complete(id: string): Promise<Upload> {
      const upload = await find(id);
      if (upload.state !== "pending") return toUpload(upload);

      const file = await storage.head(originalKey(upload));
      if (!file) throw UploadError("upload_missing");
      if (file.size !== upload.size || file.contentType !== upload.contentType) {
        throw UploadError("upload_mismatch");
      }

      const processing = await repository.transition(upload._id, ["pending"], {
        state: "processing",
      });
      // Another request completed it in between.
      if (!processing) return toUpload(await find(id));
      try {
        await enqueue(id);
      } catch (error) {
        await repository.transition(upload._id, ["processing"], { state: "pending" });
        throw error;
      }
      return toUpload(processing);
    },

    /**
     * Renders and writes the variants; run by the worker, safe to repeat. An unusable file fails
     * at once and its original is deleted; anything else is thrown to be tried again.
     */
    async process(id: string): Promise<void> {
      const upload = await repository.findById(new ObjectId(id));
      // Already done, or deleted while it was waiting.
      if (upload?.state !== "processing") return;

      const key = originalKey(upload);
      try {
        const file = await storage.get(key);
        if (!file) throw new UnusableImageError("not_an_image");
        const rendered = await renderVariants(file, purposeRules(upload.purpose), limits);
        const variants = rendered.variants.map(({ width, height }) => ({ width, height }));
        const og = rendered.og !== null;
        // Recorded before they are written, so the cleanup job finds every file.
        if (!(await repository.transition(upload._id, ["processing"], { variants, og }))) return;
        await putVariants(upload, rendered);
        await repository.transition(upload._id, ["processing"], {
          state: "ready",
          color: rendered.color,
        });
      } catch (error) {
        if (error instanceof UnusableImageError) {
          await fail(upload._id, error.failure);
          await storage.delete(key);
          log.warn({ upload: id, failure: error.failure }, "upload_unusable");
          return;
        }
        throw error;
      }
    },

    /** Gives up on an upload whose processing kept failing. */
    async processingFailed(id: string): Promise<void> {
      await fail(new ObjectId(id), "processing_failed");
    },

    sync,

    /** `ref` no longer uses any upload, e.g. because its document was deleted. */
    async dropRef(ref: string, options: SyncOptions = {}): Promise<void> {
      await sync(ref, [], options);
    },

    /**
     * Deletes uploads released at least 7 days ago and those unused for a day. Each is claimed
     * first, so nothing can use it anymore, then its files go, then its record. One that fails
     * does not keep the others, but fails the run, so it is tried again.
     */
    async cleanUp(now = new Date()): Promise<{ deleted: number }> {
      const releasedBefore = new Date(now.getTime() - RELEASED_KEPT_MS);
      const idleBefore = new Date(now.getTime() - UNUSED_KEPT_MS);
      const claimed = [];
      for (const { _id } of await repository.findDisposable(releasedBefore, idleBefore)) {
        const upload = await repository.claimDisposable(_id, releasedBefore, idleBefore);
        if (upload) claimed.push(upload);
      }
      // Also those an earlier run claimed but could not delete.
      const known = new Set(claimed.map(({ _id }) => _id.toHexString()));
      const left = (await repository.findClaimed()).filter(
        ({ _id }) => !known.has(_id.toHexString()),
      );

      let deleted = 0;
      let failed = 0;
      for (const upload of [...claimed, ...left]) {
        const details = {
          upload: upload._id.toHexString(),
          purpose: upload.purpose,
          usage: upload.usage,
        };
        try {
          await deleteFiles(upload);
          await repository.remove(upload._id);
          deleted += 1;
          log.info(details, "upload_deleted");
        } catch (err) {
          failed += 1;
          log.warn({ ...details, err }, "upload_not_deleted");
        }
      }
      if (failed > 0) throw new Error(`${failed} of ${failed + deleted} uploads were not deleted`);
      return { deleted };
    },

    /**
     * Renders the variants of a ready upload again from its original, e.g. after new widths, under
     * new addresses, since the old ones may be cached forever. Then the old files go.
     */
    async reprocess(id: string): Promise<"reprocessed" | "skipped"> {
      const upload = await find(id);
      if (upload.state !== "ready" || upload.disposing) return "skipped";
      const file = await storage.get(originalKey(upload));
      if (!file) return "skipped";

      const rendered = await renderVariants(file, purposeRules(upload.purpose), limits);
      const next = {
        _id: upload._id,
        variantToken: newToken(),
        variants: rendered.variants.map(({ width, height }) => ({ width, height })),
        og: rendered.og !== null,
      };
      await putVariants(next, rendered);
      if (
        !(await repository.replaceVariants(upload, {
          variantToken: next.variantToken,
          variants: next.variants,
          color: rendered.color,
          og: next.og,
        }))
      ) {
        // It changed meanwhile; what was just written is of no use.
        await deleteVariants(next);
        return "skipped";
      }
      await deleteVariants(upload);
      return "reprocessed";
    },

    /** Every ready upload, optionally of one purpose, for reprocessing. */
    async readyIds(purpose?: UploadPurpose): Promise<string[]> {
      return (await repository.findReady(purpose)).map(({ _id }) => _id.toHexString());
    },

    /** The images a reference uses, oldest first. */
    async imagesOf(ref: string): Promise<Image[]> {
      const images = (await repository.findByRef(ref)).map(toImage);
      return images.filter((image) => image !== null);
    },

    /** The images of several uploads by id; those that are not ready are left out. */
    async images(ids: readonly string[]): Promise<Map<string, Image>> {
      const objectIds = ids.flatMap((id) => parseId(id) ?? []);
      const uploads = objectIds.length > 0 ? await repository.findByIds(objectIds) : [];
      return new Map(
        uploads.flatMap((upload) => {
          const image = toImage(upload);
          return image ? [[image.id, image] as const] : [];
        }),
      );
    },
  };
}

export type UploadsService = ReturnType<typeof createUploadsService>;
