import type { Language } from "@jg/content/plain";
import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";
import type { MissingField, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";

/** What every block form needs from the page: its problems, its properties, where to go. */
export type BlockFormContext = {
  /** The API's problems by path with language (`blocks.3.url`, `blocks.0.text.en`). */
  errors: Record<string, string>;
  /** Missing fields to show; paths without language (`blocks.0.source`). */
  shown: MissingField[];
  /** Publishing was tried: empty required fields show too. */
  checked: boolean;
  /** The collection's properties, for the property block; empty on a singleton. */
  definitions: PropertyDefinition[];
  /** Property blocks are allowed: subpages of multitons. */
  multiton: boolean;
  /** The field "Go to field" leads to, so forms open what hides it (a gallery image, a column block). */
  reveal: { path: string } | null;
  /** Moves the focus to a field or block, by path, once it is shown; opens it unless told not to. */
  focus: (path: string, open?: boolean) => void;
};

export const BlockContext = createContext<BlockFormContext | null>(null);

export function useBlockContext(): BlockFormContext {
  const context = useContext(BlockContext);
  if (!context) throw new Error("Block forms need a BlockContext");
  return context;
}

/** The problems of one field, for `LocalizedField`, `MarkdownField` and plain fields. */
export function useFieldProblems() {
  const { t } = useTranslation();
  const { errors, shown, checked } = useBlockContext();
  return {
    /** The API's problems per language. */
    errors: (path: string): Partial<Record<Language, string>> => ({
      de: errors[`${path}.de`],
      en: errors[`${path}.en`],
    }),
    /** Images without alt text in a Markdown text, per language. */
    warnings: (path: string): Partial<Record<Language, string>> =>
      Object.fromEntries(
        shown
          .filter((field) => field.path === path && field.reason === "image_alt" && field.language)
          .map((field) => [field.language, t("blocks.imageAltMissing")]),
      ),
    /** A field with one value: the API's problem, or empty while required once publishing was tried. */
    plain: (path: string): string | undefined =>
      errors[path] ??
      (checked && shown.some((field) => field.path === path && field.reason === "required")
        ? t("form.required")
        : undefined),
    /** Something inside is missing, for the dot of a block, a column block or a gallery image. */
    marked: (path: string): boolean =>
      shown.some((field) => field.path === path || field.path.startsWith(`${path}.`)),
  };
}
