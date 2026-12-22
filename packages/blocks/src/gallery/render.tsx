import type { Language } from "@jg/content";
import { BUTTON_ICON } from "../button.ts";
import { Icon } from "../icons.tsx";
import { Image } from "../image.tsx";
import { LABELS } from "../labels.ts";
import type { ResolvedGalleryBlock } from "./schema.ts";

/** A grid cell is at least 10rem: four in the column, two on the phone. */
const GRID_SIZES = "(min-width: 2560px) 15rem, (min-width: 48rem) 12rem, 50vw";
/** A carousel item is 80 % of the track, at most 28rem. */
const CAROUSEL_SIZES = "(min-width: 2560px) 35rem, (min-width: 35rem) 28rem, 80vw";

/**
 * Each image links to its largest variant; the website's script opens the lightbox instead
 * (`data-lightbox`) and shows the carousel's buttons, which stay hidden without it.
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
        carousel ? "aspect-[4/3] shrink-0 basis-[min(80%,28rem)] snap-start" : "aspect-square"
      }`}
    >
      <Image
        image={item.image}
        alt={item.alt}
        sizes={carousel ? CAROUSEL_SIZES : GRID_SIZES}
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
    <div
      data-gallery={block.id}
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2"
    >
      <button
        type="button"
        data-carousel="previous"
        aria-label={t.previous}
        hidden
        className={BUTTON_ICON}
      >
        <Icon name="chevron-left" />
      </button>
      <div
        data-scroll-x=""
        className="col-start-2 flex snap-x snap-mandatory gap-2 overflow-x-auto [scrollbar-width:none]"
      >
        {items}
      </div>
      <button type="button" data-carousel="next" aria-label={t.next} hidden className={BUTTON_ICON}>
        <Icon name="chevron-right" />
      </button>
    </div>
  );
}
