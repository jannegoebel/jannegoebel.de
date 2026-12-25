import { type PropertyType, slugify } from "@jg/content/plain";
import {
  Calendar,
  Hash,
  Image,
  Link2,
  List,
  type LucideIcon,
  ToggleLeft,
  Type,
} from "lucide-react";

export const TYPE_ICONS: Record<PropertyType, LucideIcon> = {
  text: Type,
  select: List,
  date: Calendar,
  url: Link2,
  number: Hash,
  boolean: ToggleLeft,
  image: Image,
};

/**
 * The id of a property not yet saved; the real one comes from its name when it is. Those are slugs
 * without an underscore, so a property called "New" is not taken for an unsaved one.
 */
export const NEW_PROPERTY = "_new";

/** An id from `text` that none of `taken` has: `status`, `status-2`; random without letters. */
export function freeId(text: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = slugify(text).slice(0, 28) || crypto.randomUUID().slice(0, 8);
  let id = base;
  for (let count = 2; used.has(id); count++) id = `${base}-${count}`;
  return id;
}
