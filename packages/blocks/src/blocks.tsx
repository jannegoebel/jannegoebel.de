import type { Language } from "@jg/content";
import type { ReactNode } from "react";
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

/** With `marked`, `data-block` names the block; `contents` leaves the layout as it is. */
function Block({ id, marked, children }: { id: string; marked: boolean; children: ReactNode }) {
  if (!marked) return children;
  return (
    <div data-block={id} className="contents">
      {children}
    </div>
  );
}

const COLUMNS = { 2: "md:grid-cols-2", 3: "md:grid-cols-3" } as const;

/**
 * A page's blocks in the 80ch column, `space-4` apart. With `priority`, the first image block
 * loads at once: when nothing above it, like a cover, is the page's first image. With `blockIds`,
 * every block, also in columns, stands in an element with its id.
 */
export function Blocks({
  blocks,
  priority = false,
  blockIds = false,
  ...context
}: Context & { blocks: ResolvedBlock[]; priority?: boolean; blockIds?: boolean }) {
  const first = priority ? blocks.findIndex((block) => block.type === "image") : -1;
  return (
    <div className="flex w-full max-w-[80ch] flex-col gap-4">
      {blocks.map((block, index) => (
        <Block key={block.id} id={block.id} marked={blockIds}>
          {block.type === "columns" ? (
            <div className={`grid grid-cols-1 gap-4 ${COLUMNS[block.columns.length as 2 | 3]}`}>
              {block.columns.map((column, columnIndex) => (
                <div key={columnIndex} className="flex min-w-0 flex-col gap-4">
                  {column.map((inner) => (
                    <Block key={inner.id} id={inner.id} marked={blockIds}>
                      <InnerView block={inner} priority={false} {...context} />
                    </Block>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <InnerView block={block} priority={index === first} {...context} />
          )}
        </Block>
      ))}
    </div>
  );
}
