/** What the dashboard needs to offer the blocks: name, icon and where each may go. */
import type { Localized } from "@jg/content";
import type { Block, BlockType } from "./schema.ts";

export type BlockTypeInfo = {
  label: Localized<string>;
  /** A Lucide icon name, the same in the list, the picker and the forms. */
  icon: string;
  /** Allowed inside a columns block. */
  inColumns: boolean;
  /** Only on subpages and templates of multitons, because it shows a property. */
  multitonOnly: boolean;
};

export const BLOCK_TYPES = {
  markdown: {
    label: { de: "Markdown", en: "Markdown" },
    icon: "file-text",
    inColumns: true,
    multitonOnly: false,
  },
  heading: {
    label: { de: "Überschrift", en: "Heading" },
    icon: "heading",
    inColumns: true,
    multitonOnly: false,
  },
  image: {
    label: { de: "Bild", en: "Image" },
    icon: "image",
    inColumns: true,
    multitonOnly: false,
  },
  gallery: {
    label: { de: "Galerie", en: "Gallery" },
    icon: "images",
    inColumns: true,
    multitonOnly: false,
  },
  table: {
    label: { de: "Tabelle", en: "Table" },
    icon: "table-2",
    inColumns: true,
    multitonOnly: false,
  },
  "link-button": {
    label: { de: "Link-Button", en: "Link button" },
    icon: "link",
    inColumns: true,
    multitonOnly: false,
  },
  property: {
    label: { de: "Eigenschaft", en: "Property" },
    icon: "tag",
    inColumns: true,
    multitonOnly: true,
  },
  columns: {
    label: { de: "Spalten", en: "Columns" },
    icon: "columns-2",
    inColumns: false,
    multitonOnly: false,
  },
  divider: {
    label: { de: "Trenner/Abstand", en: "Divider/space" },
    icon: "separator-horizontal",
    inColumns: true,
    multitonOnly: false,
  },
} as const satisfies Record<BlockType, BlockTypeInfo>;

/** The order of the picker; the same as the table in app.md. */
export const BLOCK_TYPE_ORDER = Object.keys(BLOCK_TYPES) as BlockType[];

const empty = { de: "", en: "" };

/** A new block of a type, as the dashboard adds it: empty, with sensible choices preset. */
export function emptyBlock(type: BlockType, id: string, propertyId = ""): Block {
  switch (type) {
    case "markdown":
      return { id, type, source: empty };
    case "heading":
      return { id, type, text: empty, level: 2 };
    case "image":
      return { id, type, image: null, alt: empty, caption: empty, width: "text" };
    case "gallery":
      return { id, type, layout: "grid", items: [] };
    case "table":
      return {
        id,
        type,
        rows: [
          [empty, empty],
          [empty, empty],
        ],
      };
    case "link-button":
      return { id, type, label: empty, url: "", style: "plain" };
    case "property":
      return { id, type, property: propertyId };
    case "columns":
      return { id, type, columns: [[], []] };
    case "divider":
      return { id, type, kind: "line", size: "m" };
  }
}
