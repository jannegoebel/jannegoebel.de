/**
 * The renderers: pure React components without fetching or Astro APIs, rendered by the website on
 * the server and by the dashboard's preview (phase 4) in its iframe. They get resolved blocks.
 */
import type { Language } from "@jg/content";
import { DividerView } from "./divider/render.tsx";
import { GalleryView } from "./gallery/render.tsx";
import { HeadingView } from "./heading/render.tsx";
import { ImageView } from "./image/render.tsx";
import type { ResolvedInnerBlock } from "./inner.ts";
import { LinkButtonView } from "./link-button/render.tsx";
import { MarkdownView } from "./markdown/render.tsx";
import { PropertyView } from "./property/render.tsx";
import type { ResolvedBlock } from "./schema.ts";
import { TableView } from "./table/render.tsx";

export { LinkButton } from "./link-button/render.tsx";
export { PropertyValue, SIGNAL_DOT } from "./property/render.tsx";

type Context = { language: Language; siteUrl: string };

function InnerView({
  block,
  priority,
  ...context
}: Context & { block: ResolvedInnerBlock; priority: boolean }) {
  switch (block.type) {
    case "markdown":
      return <MarkdownView block={block} />;
    case "heading":
      return <HeadingView block={block} language={context.language} />;
    case "image":
      return <ImageView block={block} priority={priority} />;
    case "gallery":
      return <GalleryView block={block} language={context.language} />;
    case "table":
      return <TableView block={block} />;
    case "link-button":
      return <LinkButtonView block={block} language={context.language} />;
    case "property":
      return <PropertyView block={block} {...context} />;
    case "divider":
      return <DividerView block={block} />;
  }
}

const COLUMNS = { 2: "md:grid-cols-2", 3: "md:grid-cols-3" } as const;

/**
 * A page's blocks in the 80ch column, `space-4` apart. With `priority`, the first image block
 * loads at once: when nothing above it, like a cover, is the page's first image.
 */
export function Blocks({
  blocks,
  priority = false,
  ...context
}: Context & { blocks: ResolvedBlock[]; priority?: boolean }) {
  const first = priority ? blocks.findIndex((block) => block.type === "image") : -1;
  return (
    <div className="flex w-full max-w-[80ch] flex-col gap-4">
      {blocks.map((block, index) =>
        block.type === "columns" ? (
          <div
            key={block.id}
            className={`grid grid-cols-1 gap-4 ${COLUMNS[block.columns.length as 2 | 3]}`}
          >
            {block.columns.map((column, columnIndex) => (
              <div key={columnIndex} className="flex min-w-0 flex-col gap-4">
                {column.map((inner) => (
                  <InnerView key={inner.id} block={inner} priority={false} {...context} />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <InnerView key={block.id} block={block} priority={index === first} {...context} />
        ),
      )}
    </div>
  );
}
