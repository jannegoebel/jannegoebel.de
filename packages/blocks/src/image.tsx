/** An uploaded image as the API resolves it (`Image`, `PublicImage`), smallest variant first. */
export type ImageData = {
  url: string;
  width: number;
  height: number;
  /** The dominant color, shown until the image is there; null for images with transparency. */
  color: string | null;
  variants: { width: number; url: string }[];
};

/**
 * What the image takes of the viewport in the three widths of the image block, for `sizes`. In rem
 * of the browser's default 16px, because `sizes` ignores the page's font: the text column is 80ch
 * of IBM Plex Mono (0.6em), 48rem; wide is 120ch, 72rem. From 2560px the root grows to 125 %, and
 * so do both columns.
 */
export const IMAGE_SIZES = {
  text: "(min-width: 2560px) 60rem, (min-width: 48rem) 48rem, 100vw",
  wide: "(min-width: 2560px) 90rem, (min-width: 72rem) 72rem, 100vw",
  full: "100vw",
} as const;

/**
 * An uploaded image in the size the browser needs (design system: Image). `width` and `height`
 * keep its place while it loads, `color` fills it meanwhile. The caller sets the box and passes
 * `sizes`; only the first image of a page is `priority`.
 */
export function Image({
  image,
  alt,
  sizes,
  priority = false,
  className,
}: {
  image: ImageData;
  /** The block's alt text, or "" when the image only decorates. */
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <img
      src={image.url}
      srcSet={image.variants.map(({ url, width }) => `${url} ${width}w`).join(", ")}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={className}
      style={image.color ? { backgroundColor: image.color } : undefined}
    />
  );
}
