import type { ReactNode } from "react";
import { cn } from "@/lib/_shadcn/utils.ts";

/** A page inside the shell: padding of the design system, forms at most 80ch wide. */
export function Page({
  title,
  back,
  badge,
  actions,
  width = "narrow",
  children,
}: {
  title: string;
  /** A link back to where the page belongs, before the title. */
  back?: ReactNode;
  /** States beside the title, e.g. the type of a collection. */
  badge?: ReactNode;
  actions?: ReactNode;
  width?: "narrow" | "wide";
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex w-full flex-col gap-4 p-4 md:p-6",
        width === "narrow" ? "max-w-[80ch]" : "max-w-[120rem]",
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        {/* The badges wrap as one: if one no longer fits beside the title, all move below it. */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {back}
            <h1 className="type-page-title min-w-0 break-words">{title}</h1>
          </div>
          {badge && <div className="flex flex-none items-center gap-2">{badge}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
