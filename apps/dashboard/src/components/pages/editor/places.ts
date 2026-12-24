import { BLOCK_TYPES } from "@jg/blocks/registry";
import { useTranslation } from "react-i18next";
import type {
  MissingField,
  PageContent,
  PropertyDefinition,
} from "@/lib/api/internal/types.gen.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";

const META_FIELDS = [
  "title",
  "slug",
  "teaser",
  "publishedAt",
  "cover",
  "seoTitle",
  "seoDescription",
  "ogImage",
] as const;
type MetaField = (typeof META_FIELDS)[number];

/**
 * Where a missing field is, in words: short for the alert ("Teaser in den Einstellungen",
 * "Block 3"), long for the dialog ("Einstellungen · Teaser (EN)", "Block 3 · Markdown (EN)").
 */
export function usePlaces(definitions: PropertyDefinition[], content: PageContent) {
  const { t } = useTranslation();
  const localized = useLocalized();

  const parts = (path: string) => {
    const [first, second] = path.split(".");
    if (first === "blocks") {
      const number = Number(second) + 1;
      const type = content.blocks[Number(second)]?.type;
      return { block: { number, type: type ? localized(BLOCK_TYPES[type].label) : "" } };
    }
    if (first === "properties") {
      const definition = definitions.find(({ id }) => id === second);
      return { field: definition ? localized(definition.name) : (second ?? "") };
    }
    const meta = META_FIELDS.includes(second as MetaField) ? (second as MetaField) : "title";
    return { field: t(`pages.settings.${meta}`) };
  };

  return {
    short(missing: MissingField): string {
      const { block, field } = parts(missing.path);
      return block
        ? t("pages.editor.inBlock", { number: block.number })
        : t("pages.editor.inSettings", { field });
    },
    long(missing: MissingField): string {
      const { block, field } = parts(missing.path);
      const place = block
        ? t("pages.editor.blockPlace", block)
        : t("pages.editor.settingsPlace", { field });
      // A missing translation says enough with its language.
      const reason =
        missing.reason === "translation" ? "" : t(`pages.editor.reasons.${missing.reason}`);
      const details = [missing.language?.toUpperCase(), reason].filter(Boolean).join(", ");
      return details ? `${place} (${details})` : place;
    },
  };
}
