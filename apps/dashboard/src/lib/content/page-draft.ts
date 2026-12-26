import type { PageContent } from "@/lib/api/internal/types.gen.ts";

/** The same JSON whatever the order of keys, as the API tells a changed draft from a published one. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
      : item,
  );
}

/** Whether two drafts, or parts of them, hold the same content. */
export const sameContent = <T extends PageContent | PageContent["blocks"]>(a: T, b: T) =>
  canonical(a) === canonical(b);

/** A draft that was never saved, kept in this browser until the page is saved. */
export type DraftBackup = { revision: number; at: string; content: PageContent };

const keyOf = (pageId: string) => `jg:page-backup:${pageId}`;

export const draftBackup = {
  read(pageId: string): DraftBackup | null {
    try {
      const stored = localStorage.getItem(keyOf(pageId));
      return stored ? (JSON.parse(stored) as DraftBackup) : null;
    } catch {
      return null;
    }
  },
  write(pageId: string, backup: DraftBackup): void {
    try {
      localStorage.setItem(keyOf(pageId), JSON.stringify(backup));
    } catch {
      // A full or blocked storage costs the backup, not the editing.
    }
  },
  remove(pageId: string): void {
    try {
      localStorage.removeItem(keyOf(pageId));
    } catch {
      // As above.
    }
  },
};
