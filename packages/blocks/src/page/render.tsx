import type { Language } from "@jg/content";
import { Blocks } from "../blocks.tsx";
import { IMAGE_SIZES, Image } from "../image.tsx";
import { PropertyValue } from "../property/render.tsx";
import type { ResolvedPageContent, ShownProperty } from "./resolve.ts";

type Context = { language: Language; siteUrl: string };

/** What the view shows of a page; `date` is a subpage's day, `2026-12-19`. */
export type ShownPage = Omit<ResolvedPageContent, "teaser" | "seo"> & { date: string | null };

const DATE_FORMATS: Record<Language, Intl.DateTimeFormat> = {
  de: new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }),
};

/** A day (`2026-12-19`) as the page's language writes it: `19.12.2026`, `Dec 19, 2026`. */
function formatDate(day: string, language: Language) {
  const date = new Date(`${day}T00:00:00Z`);
  // A year still being typed in the dashboard; the API stores only days that exist.
  return Number.isNaN(date.getTime()) ? day : DATE_FORMATS[language].format(date);
}

/**
 * The card properties in a subpage's head. A URL links the first status, as a project's live
 * address links its state; without a status it stays a link of its own.
 */
function headProperties(
  properties: ShownProperty[],
): { property: ShownProperty; href: string | null }[] {
  const link = properties.find(({ display }) => display.kind === "link");
  const status = properties.find(({ display }) => display.kind === "status");
  const url = status && link?.display.kind === "link" ? link.display.url : null;
  return properties
    .filter((property) => url === null || property !== link)
    .map((property) => ({ property, href: property === status ? url : null }));
}

/**
 * The head of a subpage (design system: SubpageHead): logo, the title as the only H1, below the
 * date and the card properties. Without a logo its column is gone.
 */
function SubpageHead({ page, ...context }: Context & { page: ShownPage }) {
  const properties = headProperties(page.properties);
  return (
    <header
      className={`grid w-full items-center gap-4 ${
        page.logo ? "grid-cols-[5rem_minmax(0,1fr)]" : "grid-cols-1"
      }`}
    >
      {page.logo && (
        <div className="grid size-20 place-items-center">
          <Image
            image={{ ...page.logo, color: null }}
            alt=""
            sizes="5rem"
            className="h-auto max-h-full w-auto max-w-full object-contain"
          />
        </div>
      )}
      <h1 className="line-clamp-2 text-2xl/8 normal-case">{page.title}</h1>
      <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
        {page.date && <p className="text-xs">{formatDate(page.date, context.language)}</p>}
        {properties.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {properties.map(({ property: { id, name, display }, href }) => {
              const value = <PropertyValue key={id} name={name} display={display} {...context} />;
              if (!href) return value;
              return (
                <a
                  key={id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-accent-ink"
                >
                  {value}
                </a>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
}

/**
 * A page of a collection between navigation and footer. A subpage (design system: PageSubpage) has
 * its cover in the column's width (16:9), then the head; a singleton (PageSingleton) only its
 * title. The cover is the first image and loads at once; without it, the first image block does.
 */
export function PageView({
  kind,
  page,
  blockIds = false,
  ...context
}: Context & {
  kind: "singleton" | "subpage";
  page: ShownPage;
  /** Marks each block with its id (`data-block`), for the dashboard's preview. */
  blockIds?: boolean;
}) {
  return (
    <article className="flex w-full flex-col items-center gap-8">
      {kind === "subpage" ? (
        <div className="flex w-full max-w-[80ch] flex-col gap-4">
          {page.cover && (
            <Image
              image={page.cover}
              alt=""
              sizes={IMAGE_SIZES.text}
              priority
              className="aspect-video h-auto w-full object-cover"
            />
          )}
          <SubpageHead page={page} {...context} />
        </div>
      ) : (
        // 80ch of the body's font, as the blocks below; the title's own would be wider.
        <div className="w-full max-w-[80ch]">
          <h1 className="text-3xl normal-case">{page.title}</h1>
        </div>
      )}
      <Blocks blocks={page.blocks} priority={!page.cover} blockIds={blockIds} {...context} />
    </article>
  );
}
