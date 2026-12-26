import { cn } from "@/lib/_shadcn/utils.ts";
import type { Icon } from "@/lib/api/internal/types.gen.ts";

/** An icon of the API, drawn from its checked paths as the website draws it. */
export function IconGraphic({ icon, className }: { icon: Icon; className?: string }) {
  const line = icon.style === "line";
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill={line ? "none" : "currentColor"}
      stroke={line ? "currentColor" : "none"}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4", className)}
    >
      {icon.paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
