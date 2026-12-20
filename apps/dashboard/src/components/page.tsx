import type { ReactNode } from "react";
import { cn } from "@/lib/_shadcn/utils.ts";

/** A page inside the shell: padding of the design system, forms at most 80ch wide. */
export function Page({
  title,
  actions,
  width = "narrow",
  children,
}: {
  title: string;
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
        <h1 className="type-page-title">{title}</h1>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
