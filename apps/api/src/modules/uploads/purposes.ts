export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export type UploadPurposeRules = {
  types: readonly ImageType[];
  maxBytes: number;
  /** Variant widths, smallest first. */
  widths: readonly [number, ...number[]];
  /** Also a 1200 × 630 JPEG for link previews, which not every crawler reads as WebP. */
  og: boolean;
};

const MEGABYTE = 1024 * 1024;

/** What files may be uploaded for, and the rules of each use. Later phases add theirs. */
export const UPLOAD_PURPOSES = {
  /**
   * Images in content: blocks, Markdown, cover and OG images. The widths cover the reference
   * devices: an iPhone at full width needs about 1206 pixels, a MacBook 2940, 4K 3840.
   */
  image: {
    types: IMAGE_TYPES,
    maxBytes: 30 * MEGABYTE,
    widths: [480, 960, 1440, 1920, 2560, 3840],
    og: true,
  },
} as const satisfies Record<string, UploadPurposeRules>;

export type UploadPurpose = keyof typeof UPLOAD_PURPOSES;

export const UPLOAD_PURPOSE_NAMES = Object.keys(UPLOAD_PURPOSES) as [
  UploadPurpose,
  ...UploadPurpose[],
];

export function purposeRules(purpose: UploadPurpose): UploadPurposeRules {
  return UPLOAD_PURPOSES[purpose];
}
