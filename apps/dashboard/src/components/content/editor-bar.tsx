import type { ReactNode } from "react";

/** The bar above an editor: where it leads back to, what is edited, its state and actions. */
export function EditorBar({
  back,
  title,
  badge,
  children,
}: {
  back: ReactNode;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
      <div className="flex min-w-0 items-center gap-2">
        {back}
        <h1 className="min-w-0 truncate type-card-title">{title}</h1>
        {badge}
      </div>
      {/* A row of its own on the phone, so nothing moves when the first change shows there. */}
      <div className="flex w-full items-center justify-end gap-2 sm:w-auto">{children}</div>
    </div>
  );
}
