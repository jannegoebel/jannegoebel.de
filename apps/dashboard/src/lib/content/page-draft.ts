import type { PageContent } from "@/lib/api/internal/types.gen.ts";

/** The same JSON whatever the order of keys, as the API tells a changed draft from a published one. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
      : item,
  );
}

/** Whether two drafts, parts of them or the values of a form hold the same content. */
export const sameContent = <T>(a: T, b: T): boolean => canonical(a) === canonical(b);

/** A draft that was never saved, kept in this browser until the page is saved. */
export type DraftBackup<Content = PageContent> = { revision: number; at: string; content: Content };

const keyOf = (pageId: string) => `jg:page-backup:${pageId}`;

export const draftBackup = {
  read<Content>(pageId: string): DraftBackup<Content> | null {
    try {
      const stored = localStorage.getItem(keyOf(pageId));
      return stored ? (JSON.parse(stored) as DraftBackup<Content>) : null;
    } catch {
      return null;
    }
  },
  write(pageId: string, backup: DraftBackup<unknown>): void {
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
