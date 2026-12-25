import type { Language } from "@jg/content";
import { BUTTON_ICON } from "../button.ts";
import { Icon } from "../icons.tsx";
import { IMAGE_SIZES, Image } from "../image.tsx";
import { LABELS } from "../labels.ts";
import type { ResolvedGalleryBlock } from "./schema.ts";

/** A grid cell is at least 10rem: four in the column, two on the phone. */
const GRID_SIZES = "(min-width: 2560px) 15rem, (min-width: 48rem) 12rem, 50vw";
const TURN = `${BUTTON_ICON} aria-disabled:cursor-default aria-disabled:opacity-40`;

/**
 * Each image links to its largest variant; the website's script opens the lightbox instead
 * (`data-lightbox`). A carousel shows one image at a time, as wide as the column, and below it
 * where it stands. `carousel.ts` turns it; without JavaScript it scrolls by hand, with a scrollbar
 * instead of the buttons.
 */
export function GalleryView({
  block,
  language,
}: {
  block: ResolvedGalleryBlock;
  language: Language;
}) {
  const t = LABELS[language];
  const carousel = block.layout === "carousel";
  const items = block.items.map((item, index) => (
    <a
      key={item.image.url}
      href={item.image.url}
      data-lightbox={index}
      data-caption={item.caption ?? undefined}
      aria-label={t.enlarge(index + 1)}
      className={`relative block overflow-hidden bg-tile hover:outline-4 hover:-outline-offset-4 hover:outline-accent ${
        carousel
          ? "aspect-[4/3] shrink-0 basis-full snap-center focus-visible:-outline-offset-4"
          : "aspect-square"
      }`}
    >
      <Image
        image={item.image}
        alt={item.alt}
        sizes={carousel ? IMAGE_SIZES.text : GRID_SIZES}
        className="absolute inset-0 size-full object-cover"
      />
    </a>
  ));
  if (!carousel) {
    return (
      <div
        data-gallery={block.id}
        className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2"
      >
        {items}
      </div>
    );
  }
  return (
    <div data-gallery={block.id} data-carousel="" className="flex min-w-0 flex-col gap-2">
      <div
        data-scroll-x=""
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto [scrollbar-width:none] noscript:[scrollbar-width:auto]"
      >
        {items}
      </div>
      {items.length > 1 && (
        <div className="flex items-center justify-center gap-4 noscript:hidden">
          <button
            type="button"
            data-carousel-turn="previous"
            aria-label={t.previous}
            aria-disabled
            className={TURN}
          >
            <Icon name="chevron-left" />
          </button>
          <p aria-live="polite" aria-atomic className="text-xs">
            <span data-carousel-current="">1</span> / {items.length}
          </p>
          <button
            type="button"
            data-carousel-turn="next"
            aria-label={t.next}
            aria-disabled={false}
            className={TURN}
          >
            <Icon name="chevron-right" />
          </button>
        </div>
      )}
    </div>
  );
}
