import { randomBytes } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import { ObjectId } from "mongodb";
import type { Image } from "../../schemas/image.ts";
import type { StorageService } from "../../storage/plugin.ts";
import { UploadError } from "./errors.ts";
import { type ImageType, purposeRules } from "./purposes.ts";
import type { UploadsRepository } from "./repository.ts";
import type { NewUpload, Upload, UploadDocument, UploadFailure, UploadInput } from "./schemas.ts";
import { type ImageLimits, renderVariants, UnusableImageError } from "./variants.ts";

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

const parseId = (id: string) =>
  ObjectId.isValid(id) && /^[0-9a-f]{24}$/.test(id) ? new ObjectId(id) : null;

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
    if (state !== "ready" || !largest || !color) return null;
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
    };
  }

  const toUpload = (upload: UploadDocument): Upload => ({
    id: upload._id.toHexString(),
    purpose: upload.purpose,
    state: upload.state,
    failure: upload.failure,
    image: toImage(upload),
  });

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
        usage: "unattached",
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
        const { variants: rendered, color } = await renderVariants(
          file,
          purposeRules(upload.purpose),
          limits,
        );
        const variants = rendered.map(({ width, height }) => ({ width, height }));
        // Recorded before they are written, so the cleanup job finds every file.
        if (!(await repository.transition(upload._id, ["processing"], { variants }))) return;
        for (const { width, body } of rendered) {
          await storage.put(variantKey(upload, width), { body, contentType: "image/webp" });
        }
        await repository.transition(upload._id, ["processing"], { state: "ready", color });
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
