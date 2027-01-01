import { Image, type ImageData } from "@jg/blocks/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { type PointerEvent, type Ref, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { fill } from "../../i18n/fill.ts";
import type { Coordinates } from "../../lib/globe/view.ts";
import { BUTTON, BUTTON_ICON } from "../../lib/button.ts";
import { LIGHTBOX_CLOSED } from "../../scripts/gallery.ts";

export interface JannegramPlace {
  id: string;
  name: string;
  coordinates: Coordinates;
  /** `day` for machines, `text` in the page's language. */
  date: { day: string; text: string } | null;
  tags: string[];
  images: { image: ImageData; alt: string }[];
}

export interface PlaceTexts {
  /** With `{number}` and `{count}`. */
  image: string;
  previous: string;
  next: string;
  close: string;
}

/** The image is at most 30rem high and wide, between the two arrows. */
const IMAGE_SIZES = "(min-width: 2560px) 30rem, (min-width: 30rem) 24rem, 75vw";
const SWIPE = 50;
const TARGET = "min-h-11 min-w-11 justify-center";

/**
 * A place as in v2 (design system: PlacePopup): date, name, tags and one image at a time, in a
 * circle. It fills the free half of the stage, or stands above the list where there is no globe.
 * The lightbox of the galleries opens the images; without JavaScript they stand side by side.
 */
export function PlacePopup({
  place,
  heading,
  closeHref,
  onClose,
  t,
  className,
}: {
  place: JannegramPlace;
  heading: Ref<HTMLHeadingElement>;
  closeHref: string;
  onClose: () => void;
  t: PlaceTexts;
  className: string;
}) {
  const { name, date, tags, images } = place;
  const [index, setIndex] = useState(0);
  const gallery = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const turn = (by: number) => setIndex((index + by + images.length) % images.length);

  // The lightbox gives the focus back to its last image, which has to be the one shown here.
  useEffect(() => {
    const element = gallery.current!;
    const follow = (event: Event) => {
      const link = (event.target as Element).closest<HTMLElement>("[data-lightbox]");
      flushSync(() => setIndex(Number(link!.dataset.lightbox)));
    };
    element.addEventListener(LIGHTBOX_CLOSED, follow);
    return () => element.removeEventListener(LIGHTBOX_CLOSED, follow);
  }, []);

  function release(event: PointerEvent) {
    const distance = event.clientX - (start.current ?? event.clientX);
    start.current = null;
    if (Math.abs(distance) >= SWIPE) turn(distance < 0 ? 1 : -1);
  }

  return (
    <article
      aria-labelledby="place-name"
      className={`mx-auto flex w-full max-w-[30rem] flex-col gap-1 bg-background ${className}`}
    >
      <header className="min-h-11 shrink-0 px-11">
        {date && (
          <p className="text-sm/5 font-medium">
            <time dateTime={date.day}>{date.text}</time>
          </p>
        )}
        <h2
          ref={heading}
          id="place-name"
          tabIndex={-1}
          className="line-clamp-3 text-lg/6 font-bold wrap-anywhere text-accent-ink normal-case outline-none md:text-xl/7"
        >
          {name}
        </h2>
        {tags.length > 0 && (
          <p className="truncate text-sm/5 font-light normal-case">
            {tags.map((tag) => `#${tag}`).join(" ")}
          </p>
        )}
      </header>
      {/* Shrinks with the popup, whose height the page limits. */}
      <div className="grid min-h-0 basis-[30rem] grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] grid-rows-[minmax(0,1fr)] items-center">
        {images.length > 1 && (
          <button
            type="button"
            aria-label={t.previous}
            onClick={() => turn(-1)}
            className={`${BUTTON_ICON} ${TARGET} noscript:hidden`}
          >
            <ChevronLeft aria-hidden />
          </button>
        )}
        <div
          ref={gallery}
          data-gallery={place.id}
          data-scroll-x
          onPointerDown={(event) => {
            if (event.pointerType !== "mouse") start.current = event.clientX;
          }}
          onPointerUp={release}
          onPointerCancel={() => (start.current = null)}
          className="relative col-start-2 size-full touch-pan-y noscript:flex noscript:gap-2 noscript:overflow-x-auto"
        >
          {images.map(({ image, alt }, position) => (
            <a
              key={image.url}
              href={image.url}
              data-lightbox={position}
              aria-label={fill(t.image, { number: position + 1, count: images.length })}
              draggable={false}
              className={`absolute inset-0 animate-[globe-fade_0.5s_ease-out] noscript:relative noscript:block noscript:shrink-0 noscript:basis-full ${position === index ? "block" : "hidden"}`}
            >
              {/* Its colour would also fill what a contained image leaves free. */}
              <Image
                image={{ ...image, color: null }}
                alt={alt}
                sizes={IMAGE_SIZES}
                className="absolute inset-0 size-full object-contain"
              />
            </a>
          ))}
        </div>
        {images.length > 1 && (
          <button
            type="button"
            aria-label={t.next}
            onClick={() => turn(1)}
            className={`${BUTTON_ICON} ${TARGET} col-start-3 noscript:hidden`}
          >
            <ChevronRight aria-hidden />
          </button>
        )}
      </div>
      <p
        aria-live="polite"
        className="min-h-5 shrink-0 text-center text-sm/5 font-light noscript:hidden"
      >
        {images.length > 1 && `${index + 1} / ${images.length}`}
      </p>
      <a
        href={closeHref}
        aria-label={t.close}
        onClick={(event) => {
          event.preventDefault();
          onClose();
        }}
        className={`${BUTTON} ${TARGET} absolute top-0 right-2 opacity-70 hover:opacity-100 focus-visible:opacity-100 [&_svg]:size-4`}
      >
        <X aria-hidden />
      </a>
    </article>
  );
}
