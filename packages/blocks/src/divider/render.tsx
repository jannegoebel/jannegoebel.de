import type { ResolvedDividerBlock } from "./schema.ts";

const SPACE = { s: "h-4", m: "h-8", l: "h-16" } as const;

export function DividerView({ block }: { block: ResolvedDividerBlock }) {
  if (block.kind === "line") return <hr className="my-2 h-px w-full border-0 bg-orange-600" />;
  return <div aria-hidden="true" className={SPACE[block.size]} />;
}
