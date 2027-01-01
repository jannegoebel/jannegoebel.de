import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/_shadcn/utils.ts";

export type LinkListItem = {
  key: string;
  link: LinkProps;
  /** An icon, or an image that shows as a whole, such as a logo; rows of text have none. */
  icon?: ReactNode;
  /** The image is a photo: larger, and it fills its box. */
  photo?: boolean;
  title: string;
  text: string;
  /** Something is missing: a dot before the text. */
  warning?: boolean;
  /** Shows a long text as a whole, on more than one line. */
  wrap?: boolean;
  /** Its state, before the chevron. */
  badge?: ReactNode;
};

/** Pages of an area as rows (design system: Inhalte): icon, title, a line below, a chevron. */
export function LinkList({ items }: { items: LinkListItem[] }) {
  return (
    <ul className="flex flex-col border">
      {items.map(({ key, link, icon, photo, title, text, warning, wrap, badge }) => (
        <li key={key} className="border-t first:border-t-0">
          <Link
            {...link}
            className="flex min-h-control-touch items-center gap-3 p-3 outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            {icon && (
              // The row is as high as the box: otherwise an upright image makes it as high as itself.
              <span
                aria-hidden
                className={cn(
                  "grid shrink-0 grid-cols-1 grid-rows-1 place-items-center overflow-hidden bg-muted [&_img]:size-full [&_svg]:size-4",
                  photo ? "size-11 [&_img]:object-cover" : "size-8 [&_img]:object-contain",
                )}
              >
                {icon}
              </span>
            )}
            <span className="min-w-0 flex-1">
              {/* Without an icon the title is all there is to know a row by. */}
              <span className={cn("block type-ui", icon ? "truncate" : "line-clamp-2 break-words")}>
                {title}
              </span>
              <span className={cn("block text-muted-foreground", !wrap && "truncate")}>
                {warning && (
                  <span
                    aria-hidden
                    className="mr-1.5 inline-block size-1.5 rounded-full bg-warning align-middle"
                  />
                )}
                {text}
              </span>
            </span>
            {badge && <span className="flex shrink-0">{badge}</span>}
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
