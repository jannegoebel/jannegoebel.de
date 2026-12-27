import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { saveDraftMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { getPage } from "@/lib/api/internal/sdk.gen.ts";
import type { Page, PageContent, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";
import type { SaveProblem } from "@/lib/content/autosave.ts";
import { sameContent } from "@/lib/content/page-draft.ts";
import { SAVE_TIMEOUT, useDraftAutosave } from "@/lib/content/use-draft-autosave.ts";
import { asStored, draftProblems } from "./draft-check.ts";

/** Autosave of a page's draft in the editor. */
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
        signal: AbortSignal.timeout(SAVE_TIMEOUT),
      });
      return data;
    },
    load: async () => {
      const { data } = await getPage({
        path: { id: page.id },
        signal: AbortSignal.timeout(SAVE_TIMEOUT),
        throwOnError: true,
      });
      return data.data;
    },
    holds: (now: Page, content: PageContent) =>
      sameContent(now.draft, asStored(page.kind, known, content)),
    onSaved,
    onInvalid,
  };
  return useDraftAutosave(page, draft, handlers);
}
