import { useMutation } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { saveDraftMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { getPage } from "@/lib/api/internal/sdk.gen.ts";
import type { Page, PageContent, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";
import { createAutosave, type SaveProblem } from "@/lib/content/autosave.ts";
import { sameContent } from "@/lib/content/page-draft.ts";
import { asStored, draftProblems } from "./draft-check.ts";

/** A request without an answer for this long counts as failed, so the next can go. */
const TIMEOUT = 30_000;

/**
 * Autosave of a page's draft (`createAutosave`) in the editor: every change of `draft` goes in,
 * what the API answered comes out. It also saves when the tab goes to the background, which on the
 * phone may be the last anyone hears of it, and as soon as the network is back.
 */
export function useAutosave({
  page,
  definitions,
  draft,
  onSaved,
  onInvalid,
}: {
  /** As it was when the editor opened. */
  page: Page;
  definitions: PropertyDefinition[];
  draft: PageContent;
  onSaved: (page: Page) => void;
  onInvalid: (problems: SaveProblem[]) => void;
}) {
  const [atStart] = useState(definitions);
  const known = useMemo(
    // A property deleted since still counts: the API tells it as a conflict, not as a bad value.
    () => [
      ...definitions,
      ...atStart.filter(({ id }) => !definitions.some((each) => each.id === id)),
    ],
    [definitions, atStart],
  );

  const { mutateAsync } = useMutation(saveDraftMutation());
  const handlers = {
    check: (content: PageContent) => draftProblems(page.kind, known, content),
    send: async (content: PageContent, revision: number) => {
      const { data } = await mutateAsync({
        path: { id: page.id },
        body: { revision, content },
        signal: AbortSignal.timeout(TIMEOUT),
      });
      return data;
    },
    load: async () => {
      const { data } = await getPage({
        path: { id: page.id },
        signal: AbortSignal.timeout(TIMEOUT),
        throwOnError: true,
      });
      return data.data;
    },
    holds: (now: Page, content: PageContent) =>
      sameContent(now.draft, asStored(page.kind, known, content)),
    onSaved,
    onInvalid,
  };
  const [autosave] = useState(() =>
    createAutosave<PageContent, Page>({
      ...handlers,
      saved: page,
      content: draft,
      same: sameContent,
    }),
  );
  useLayoutEffect(() => autosave.use(handlers));
  const state = useSyncExternalStore(autosave.subscribe, autosave.state);

  useEffect(() => {
    autosave.start();
    return () => autosave.stop();
  }, [autosave]);
  useEffect(() => autosave.change(draft), [autosave, draft]);

  useEffect(() => {
    // Closing or reloading the tab cannot wait for an answer: the copy in this browser is for that.
    let closing = false;
    const onPageHide = () => (closing = true);
    const onPageShow = () => (closing = false);
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && !closing) void autosave.flush();
    };
    const onOnline = () => autosave.retry();
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [autosave]);

  return { ...state, autosave };
}
