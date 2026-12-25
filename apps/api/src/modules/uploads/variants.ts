import sharp from "sharp";
import type { ImageType } from "./purposes.ts";
import type { StoredVariant } from "./schemas.ts";

export type ImageLimits = {
  /** An iPhone's 48 megapixels fit twice. */
  maxPixels: number;
  /** WebP's limit per side. */
  maxSide: number;
};

export const IMAGE_LIMITS: ImageLimits = { maxPixels: 100_000_000, maxSide: 16_383 };
const QUALITY = 82;

/** The size link previews expect (Open Graph, X, LinkedIn). */
export const OG_SIZE = { width: 1200, height: 630 } as const;

export type RenderedVariant = StoredVariant & { body: Uint8Array };
/**
 * `color` is null for an image with transparency: a fill behind it would show through. `og` is the
 * link preview, if the purpose asks for one.
 */
export type RenderedImage = {
  variants: RenderedVariant[];
  color: string | null;
  og: Uint8Array | null;
};

/** A file that can never become variants, so processing it is not retried. */
export class UnusableImageError extends Error {
  override readonly name = "UnusableImageError";
  readonly failure: "not_an_image" | "image_too_large";

  constructor(failure: UnusableImageError["failure"], cause?: unknown) {
    super(failure, { cause });
    this.failure = failure;
  }
}

const AVIF_BRANDS = new Set(["avif", "avis"]);

/**
 * The type of an image by its first bytes, whatever it claims to be. Deciding this ourselves keeps
 * formats we don't accept, such as SVG or HEIC, away from the image library.
 */
export function detectImageType(file: Uint8Array): ImageType | null {
  const bytes = Buffer.from(file.buffer, file.byteOffset, Math.min(file.byteLength, 32));
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from("\x89PNG\r\n\x1a\n", "latin1"))) return "image/png";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  // An ISO media file: its major brand, or one of the compatible ones, says AVIF. HEIC says heic.
  if (bytes.length >= 16 && bytes.toString("latin1", 4, 8) === "ftyp") {
    const boxEnd = Math.min(bytes.readUInt32BE(0), bytes.length);
    for (let offset = 8; offset + 4 <= boxEnd; offset += 4) {
      if (offset === 12) continue; // the minor version
      if (AVIF_BRANDS.has(bytes.toString("latin1", offset, offset + 4))) return "image/avif";
    }
  }
  return null;
}

/** The widths an image gets: never upscaled, and one at its own width if it can't fill the last. */
export function variantWidths(imageWidth: number, widths: readonly number[]): number[] {
  const largest = Math.min(imageWidth, Math.max(...widths));
  return [...widths.filter((width) => width < largest), largest];
}

const hex = (value: number) => value.toString(16).padStart(2, "0");

/**
 * Renders an image as WebP variants, upright and without metadata, smallest first, and finds its
 * dominant color. With `og`, also a JPEG of exactly 1200 × 630, cut where the image is most
 * interesting and on white where it is transparent.
 */
export async function renderVariants(
  file: Uint8Array,
  {
    types,
    widths,
    og = false,
  }: { types: readonly ImageType[]; widths: readonly number[]; og?: boolean },
  limits: ImageLimits = IMAGE_LIMITS,
): Promise<RenderedImage> {
  const type = detectImageType(file);
  if (!type || !types.includes(type)) throw new UnusableImageError("not_an_image");

  try {
    const image = sharp(file, { limitInputPixels: false, failOn: "error" });
    const { autoOrient } = await image.metadata();
    const { width, height } = autoOrient;
    if (width * height > limits.maxPixels || Math.max(width, height) > limits.maxSide) {
      throw new UnusableImageError("image_too_large");
    }

    const variants: RenderedVariant[] = [];
    for (const target of variantWidths(width, widths)) {
      // One after the other, so a large image is not decoded several times at once.
      const { data, info } = await image
        .clone()
        .autoOrient()
        .resize({ width: target, withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toBuffer({ resolveWithObject: true });
      variants.push({ width: info.width, height: info.height, body: data });
    }
    // The smallest variant has the same colors and is quick to read.
    const { dominant, isOpaque } = await sharp(variants[0]!.body).stats();
    const color = isOpaque ? `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}` : null;
    const preview = og
      ? await image
          .clone()
          .autoOrient()
          .resize({ ...OG_SIZE, fit: "cover", position: sharp.strategy.attention })
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: QUALITY, mozjpeg: true })
          .toBuffer()
      : null;
    return { variants, color, og: preview };
  } catch (error) {
    if (error instanceof UnusableImageError) throw error;
    throw new UnusableImageError("not_an_image", error);
  }
}
