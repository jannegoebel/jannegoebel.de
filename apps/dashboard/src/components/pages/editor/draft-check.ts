import { pageContentSchema } from "@jg/blocks/schema";
import type { PageContent, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";
import type { SaveProblem } from "@/lib/content/autosave.ts";

type Kind = "singleton" | "subpage";

/** What the API would refuse, by the same schema; the fields' paths have their language. */
export function draftProblems(
  kind: Kind,
  definitions: PropertyDefinition[],
  content: PageContent,
): SaveProblem[] {
  const parsed = pageContentSchema(kind, definitions).safeParse(content);
  if (parsed.success) return [];
  const problems = parsed.error.issues.map((issue) => ({
    path: issue.path.join("."),
    code: codeOf(issue),
  }));
  // One per field.
  return problems.filter(({ path }, at) => problems.findIndex((each) => each.path === path) === at);
}

/** zod's code, or one that says more where people type something half: addresses and slugs. */
function codeOf(issue: { code: string; path: PropertyKey[]; format?: unknown }): string {
  if (issue.format === "url" || issue.path.at(-1) === "url") return "invalid_url";
  if (issue.path[1] === "slug") return "invalid_slug";
  return issue.code;
}

/** The content as the API stores it, e.g. with its texts trimmed; as it is if it does not fit. */
export function asStored(
  kind: Kind,
  definitions: PropertyDefinition[],
  content: PageContent,
): PageContent {
  const parsed = pageContentSchema(kind, definitions).safeParse(content);
  return parsed.success ? (parsed.data as PageContent) : content;
}
