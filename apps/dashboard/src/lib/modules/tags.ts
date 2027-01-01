import type { SaveProblem } from "../content/autosave.ts";

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;

/** The tags of a form; `tagText` is what is typed but not a tag yet. */
export type TagsForm = { tags: string[]; tagText: string };

/**
 * `tags` with those in `text`, separated by commas and without a leading `#`. One that is there
 * already, however it is written, is not added again.
 */
export function withTags(tags: string[], text: string): string[] {
  const next = [...tags];
  for (const part of text.split(",")) {
    const tag = part.trim().replace(/^#+\s*/, "");
    const known = next.some((each) => each.toLowerCase() === tag.toLowerCase());
    if (tag && !known) next.push(tag);
  }
  return next;
}

/** The form with what was typed as a tag among the tags, as it is saved. */
export const withTypedTags = <Form extends TagsForm>(form: Form): Form =>
  form.tagText === "" ? form : { ...form, tags: withTags(form.tags, form.tagText), tagText: "" };

/** What the API would refuse about the tags. */
export const tagsProblems = ({ tags }: TagsForm): SaveProblem[] => [
  ...(tags.length > MAX_TAGS ? [{ path: "tags", code: "tags_too_many" }] : []),
  ...(tags.some((tag) => tag.length > MAX_TAG_LENGTH)
    ? [{ path: "tags", code: "tag_too_long" }]
    : []),
];
