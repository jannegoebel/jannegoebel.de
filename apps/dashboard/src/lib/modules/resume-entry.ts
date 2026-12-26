import type { Localized } from "@jg/content/plain";
import type { Image, ResumeEntry, ResumeEntryFieldsInput } from "../api/internal/types.gen.ts";
import type { SaveProblem } from "../content/autosave.ts";
import { isLink, localizedProblems } from "./problems.ts";

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;

/** A month as the form holds it: `01` to `12` and a year, either empty until it is chosen. */
export type MonthValue = { month: string; year: string };

/** A resume entry as the form holds it. */
export type ResumeForm = {
  kind: ResumeEntry["kind"];
  title: Localized<string>;
  organization: string;
  url: string;
  start: MonthValue;
  /** Kept while `ongoing`, so taking that back brings it back. */
  end: MonthValue;
  ongoing: boolean;
  logo: Image | null;
  tags: string[];
  /** What is typed but not a tag yet; saving makes it one. */
  tagText: string;
};

const monthOf = (value: string | null): MonthValue => ({
  month: value?.slice(5) ?? "",
  year: value?.slice(0, 4) ?? "",
});

const monthText = ({ month, year }: MonthValue) => `${year.trim()}-${month}`;

export function resumeForm(entry: ResumeEntry | null): ResumeForm {
  return {
    kind: entry?.kind ?? "profession",
    title: entry?.title ?? { de: "", en: "" },
    organization: entry?.organization.name ?? "",
    url: entry?.organization.url ?? "",
    start: monthOf(entry?.start ?? null),
    end: monthOf(entry?.end ?? null),
    ongoing: entry !== null && entry.end === null,
    logo: entry?.logo ?? null,
    tags: entry?.tags ?? [],
    tagText: "",
  };
}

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
export const withTypedTags = (form: ResumeForm): ResumeForm =>
  form.tagText === "" ? form : { ...form, tags: withTags(form.tags, form.tagText), tagText: "" };

export function resumeInput(form: ResumeForm): ResumeEntryFieldsInput {
  const title = { de: form.title.de.trim(), en: form.title.en.trim() };
  return {
    kind: form.kind,
    title: title.de || title.en ? title : null,
    organization: { name: form.organization.trim(), url: form.url.trim() || null },
    start: monthText(form.start),
    end: form.ongoing ? null : monthText(form.end),
    logo: form.logo?.id ?? null,
    tags: form.tags,
  };
}

function monthProblems(path: string, value: MonthValue): SaveProblem[] {
  if (!value.month || !value.year.trim()) return [{ path, code: "required" }];
  return /^(?:19|20)\d{2}$/.test(value.year.trim()) ? [] : [{ path, code: "month_invalid" }];
}

/** What the API would refuse, by its paths and in the order of the form. */
export function resumeProblems(form: ResumeForm): SaveProblem[] {
  const start = monthProblems("start", form.start);
  const end = form.ongoing ? [] : monthProblems("end", form.end);
  const url = form.url.trim();
  return [
    ...localizedProblems("title", form.title, false),
    ...(form.organization.trim() ? [] : [{ path: "organization.name", code: "required" }]),
    ...(url && !isLink(url, ["https:", "http:"])
      ? [{ path: "organization.url", code: "url_invalid" }]
      : []),
    ...start,
    ...end,
    ...(!form.ongoing &&
    start.length + end.length === 0 &&
    monthText(form.end) < monthText(form.start)
      ? [{ path: "end", code: "end_before_start" }]
      : []),
    ...(form.tags.length > MAX_TAGS ? [{ path: "tags", code: "tags_too_many" }] : []),
    ...(form.tags.some((tag) => tag.length > MAX_TAG_LENGTH)
      ? [{ path: "tags", code: "tag_too_long" }]
      : []),
  ];
}
