import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export type LinkListItem = {
  key: string;
  link: LinkProps;
  /** An icon, or an image that shows as a whole, such as a logo. */
  icon: ReactNode;
  title: string;
  text: string;
};

/** Pages of an area as rows (design system: Inhalte): icon, title, a line below, a chevron. */
export function LinkList({ items }: { items: LinkListItem[] }) {
  return (
    <ul className="flex flex-col border">
      {items.map(({ key, link, icon, title, text }) => (
        <li key={key} className="border-t first:border-t-0">
          <Link
            {...link}
            className="grid min-h-control-touch grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3 outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <span
              aria-hidden
              className="grid size-8 place-items-center bg-muted [&_img]:size-8 [&_img]:object-contain [&_svg]:size-4"
            >
              {icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate type-ui">{title}</span>
              <span className="block truncate text-muted-foreground">{text}</span>
            </span>
            <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
