import { FileText, LayoutTemplate } from "lucide-react";
import type { CollectionType } from "@/lib/api/internal/types.gen.ts";

/** A multiton is a stack of pages, a singleton one page with its own layout. */
export function CollectionIcon({ type }: { type: CollectionType }) {
  return type === "multiton" ? <FileText aria-hidden /> : <LayoutTemplate aria-hidden />;
}
