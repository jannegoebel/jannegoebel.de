import { useEffect, useRef, useState } from "react";
import type { Page, PageContent } from "@/lib/api/internal/types.gen.ts";
import { type DraftBackup, draftBackup, sameContent } from "@/lib/content/page-draft.ts";

/**
 * The copy in this browser of what is not saved: without network, invalid, after a conflict, or
 * because the tab was closed too soon. The next visit offers it.
 */
export function useDraftBackup({
  page,
  draft,
  dirty,
  revision,
  asStored,
}: {
  /** As it was when the editor opened. */
  page: Page;
  draft: PageContent;
  dirty: boolean;
  /** The revision the draft builds on. */
  revision: number;
  asStored: (content: PageContent) => PageContent;
}) {
  const [opened] = useState(page.revision);
  const [offer, setOffer] = useState<DraftBackup | null>(() => {
    const backup = draftBackup.read(page.id);
    // One that was saved after all, and only trimmed, is nothing to offer.
    return backup && !sameContent(asStored(backup.content), page.draft) ? backup : null;
  });

  // Written shortly after each change, and at once on leaving.
  const latest = useRef<DraftBackup | null>(null);
  useEffect(() => {
    if (!dirty) {
      latest.current = null;
      // The offer is on until it gets an answer, whatever was typed and saved since.
      if (offer) draftBackup.write(page.id, offer);
      else draftBackup.remove(page.id);
      return;
    }
    latest.current = { revision, at: new Date().toISOString(), content: draft };
    const timer = setTimeout(
      () => latest.current && draftBackup.write(page.id, latest.current),
      300,
    );
    return () => clearTimeout(timer);
  }, [draft, dirty, offer, revision, page.id]);

  const flush = useRef(() => {
    if (latest.current) draftBackup.write(page.id, latest.current);
  });
  useEffect(() => {
    const write = flush.current;
    window.addEventListener("pagehide", write);
    return () => {
      window.removeEventListener("pagehide", write);
      write();
    };
  }, []);

  return {
    offer,
    /** The page was saved elsewhere after what is offered. */
    outdated: offer !== null && offer.revision !== opened,
    /** The offer has its answer. */
    settle: () => setOffer(null),
    /** Writes what is not saved now, e.g. before a reload. */
    flush: () => flush.current(),
    /** Nothing is worth keeping: the page is gone. */
    forget: () => {
      latest.current = null;
      draftBackup.remove(page.id);
    },
  };
}
