import type { ReactNode } from "react";

/** A full-page message for states such as "not found" or "something went wrong". */
export function PageMessage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-4 text-center md:p-6">
      <div className="flex max-w-md flex-col gap-2">
        <h1 className="type-page-title">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {children}
    </main>
  );
}
