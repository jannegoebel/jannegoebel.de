import { COLUMN_BLOCK_LIMIT, PAGE_BLOCK_LIMIT } from "@jg/blocks/schema";
import { useTranslation } from "react-i18next";
import type { SaveProblem } from "@/lib/content/autosave.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";

/** A problem in words. "Too long" fits a text; a list of blocks says how many it takes. */
export function useProblemText(): (problem: SaveProblem) => string {
  const { t } = useTranslation();
  const issueText = useIssueText();
  return ({ path, code }) => {
    if (code === "too_big" && path === "blocks") {
      return t("blocks.tooMany", { count: PAGE_BLOCK_LIMIT });
    }
    if (code === "too_big" && /^blocks\.\d+\.columns\.\d+$/.test(path)) {
      return t("blocks.tooMany", { count: COLUMN_BLOCK_LIMIT });
    }
    return issueText(code);
  };
}
