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
    const [first, second, ...rest] = path.split(".");
    // The list as a whole, e.g. with too many blocks.
    if (path === "blocks") return { place: t("pages.editor.tabs.content") };
    if (first === "blocks") {
      const number = Number(second) + 1;
      const block = content.blocks[Number(second)];
      const words: string[] = block ? [localized(BLOCK_TYPES[block.type].label)] : [];
      // Inside: a column's block (`columns.1.0`), a gallery's image (`items.2`).
      if (block?.type === "columns" && rest[0] === "columns") {
        const inner = block.columns[Number(rest[1])]?.[Number(rest[2])];
        words.push(t("blocks.column", { number: Number(rest[1]) + 1 }));
        if (inner) words.push(localized(BLOCK_TYPES[inner.type].label));
        if (inner?.type === "gallery" && rest[4] === "items") {
          words.push(t("blocks.gallery.image", { number: Number(rest[5]) + 1 }));
        }
      } else if (block?.type === "gallery" && rest[0] === "items") {
        words.push(t("blocks.gallery.image", { number: Number(rest[1]) + 1 }));
      }
      return { block: { number, type: words.join(" · ") } };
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
      const { place, block, field } = parts(missing.path);
      if (place) return place;
      return block
        ? t("pages.editor.inBlock", { number: block.number })
        : t("pages.editor.inSettings", { field });
    },
    long(missing: MissingField): string {
      const { place: whole, block, field } = parts(missing.path);
      const place =
        whole ??
        (block ? t("pages.editor.blockPlace", block) : t("pages.editor.settingsPlace", { field }));
      // A missing translation says enough with its language.
      const reason =
        missing.reason === "translation" ? "" : t(`pages.editor.reasons.${missing.reason}`);
      const details = [missing.language?.toUpperCase(), reason].filter(Boolean).join(", ");
      return details ? `${place} (${details})` : place;
    },
  };
}
