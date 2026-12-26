import type { ObjectId } from "mongodb";
import { z } from "zod";
import { ImageSchema } from "../../schemas/image.ts";
import { UPLOAD_PURPOSE_NAMES, type UploadPurpose } from "./purposes.ts";

/** Processing: from the URL being issued to the variants being written. */
export const UPLOAD_STATES = ["pending", "processing", "ready", "failed"] as const;
export type UploadState = (typeof UPLOAD_STATES)[number];

export const UPLOAD_FAILURES = ["not_an_image", "image_too_large", "processing_failed"] as const;
export type UploadFailure = (typeof UPLOAD_FAILURES)[number];

const UploadPurposeSchema = z.enum(UPLOAD_PURPOSE_NAMES).meta({ id: "UploadPurpose" });

export const UploadInputSchema = z
  .object({
    purpose: UploadPurposeSchema,
    contentType: z.string().min(1).max(100).meta({ description: "i.e. image/jpeg" }),
    size: z.int().min(1).meta({ description: "Exact size of the file in bytes" }),
  })
  .meta({ id: "UploadFields" });

export type UploadInput = z.infer<typeof UploadInputSchema>;

export const UploadSchema = z
  .object({
    id: z.string(),
    purpose: UploadPurposeSchema,
    state: z.enum(UPLOAD_STATES),
    failure: z.enum(UPLOAD_FAILURES).nullable().meta({ description: "Why it is `failed`" }),
    image: ImageSchema.nullable().meta({ description: "Once it is `ready`" }),
  })
  .meta({ id: "Upload" });

export type Upload = z.infer<typeof UploadSchema>;

export const NewUploadSchema = z
  .object({
    upload: UploadSchema,
    url: z.string().meta({ description: "Where to PUT the file, valid for 10 minutes" }),
    contentType: z.string().meta({ description: "The Content-Type header to send" }),
  })
  .meta({ id: "NewUpload" });

export type NewUpload = z.infer<typeof NewUploadSchema>;

/** How many uploads one request may ask for; the ids still fit into a URL. */
export const MAX_LISTED_UPLOADS = 200;

export const UploadQuerySchema = z.object({
  ids: z
    .string()
    .transform((ids) => ids.split(","))
    .pipe(z.array(z.string()).max(MAX_LISTED_UPLOADS))
    .meta({ description: `Up to ${MAX_LISTED_UPLOADS} ids, separated by commas` }),
});

export const UploadParamsSchema = z.object({ id: z.string() });

export type StoredVariant = { width: number; height: number };

export type UploadDocument = {
  _id: ObjectId;
  purpose: UploadPurpose;
  contentType: string;
  size: number;
  /** The unguessable part of the original's key; never leaves the API except in its upload URL. */
  originalToken: string;
  /**
   * The unguessable part of the variants' keys. The id alone could be derived from others, and a
   * known variant must not lead to the original with its metadata, so each has its own.
   */
  variantToken: string;
  state: UploadState;
  failure: UploadFailure | null;
  /** Smallest first; known before they are written, usable once `ready`. */
  variants: StoredVariant[];
  /**
   * Whether the link preview (`og`) was written; uploads made before it existed get it from
   * `uploads:reprocess`.
   */
  og?: boolean;
  /** The dominant color, `#rrggbb`; known once `ready`. */
  color: string | null;
  /**
   * What uses it, e.g. `page:<id>:draft`. Never used: `unattached`; used: `attached`; no longer
   * used: `released` since `releasedAt`. The cleanup job deletes what stays unused.
   */
  refs: string[];
  usage: "unattached" | "attached" | "released";
  releasedAt: Date | null;
  /** Set by the cleanup job before it deletes the files; nothing may use it anymore. */
  disposing?: true;
  createdAt: Date;
  updatedAt: Date;
};
