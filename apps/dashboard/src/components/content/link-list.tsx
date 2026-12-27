import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/_shadcn/utils.ts";

export type LinkListItem = {
  key: string;
  link: LinkProps;
  /** An icon, or an image that shows as a whole, such as a logo. */
  icon: ReactNode;
  /** The image is a photo: larger, and it fills its box. */
  photo?: boolean;
  title: string;
  text: string;
  /** Shows a long text as a whole, on more than one line. */
  wrap?: boolean;
  /** Its state, before the chevron. */
  badge?: ReactNode;
};

/** Pages of an area as rows (design system: Inhalte): icon, title, a line below, a chevron. */
export function LinkList({ items }: { items: LinkListItem[] }) {
  return (
    <ul className="flex flex-col border">
      {items.map(({ key, link, icon, photo, title, text, wrap, badge }) => (
        <li key={key} className="border-t first:border-t-0">
          <Link
            {...link}
            className="grid min-h-control-touch grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 p-3 outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <span
              aria-hidden
              className={cn(
                "grid place-items-center bg-muted [&_img]:size-full [&_svg]:size-4",
                photo ? "size-11 [&_img]:object-cover" : "size-8 [&_img]:object-contain",
              )}
            >
              {icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate type-ui">{title}</span>
              <span className={cn("block text-muted-foreground", !wrap && "truncate")}>{text}</span>
            </span>
            <span className="flex">{badge}</span>
            <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
