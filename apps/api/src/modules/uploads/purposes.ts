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

/** What files may be uploaded for, and the rules of each use. */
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
  /**
   * The logo of a resume entry: 80 to 260 CSS pixels wide, so 416 on an iPad. Fitted, never cut.
   */
  logo: {
    types: IMAGE_TYPES,
    maxBytes: 30 * MEGABYTE,
    widths: [160, 320, 640],
    og: false,
  },
  /**
   * A profile image, shown round and cut from the middle: 32 pixels in the sidebar, up to 480 on
   * the contact page. A landscape photo needs more than that to fill its height.
   */
  "profile-image": {
    types: IMAGE_TYPES,
    maxBytes: 30 * MEGABYTE,
    widths: [160, 320, 480, 960],
    og: false,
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
