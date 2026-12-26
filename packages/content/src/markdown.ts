import type { Element, ElementContent, Root as HastRoot } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import type { Root as MdastRoot } from "mdast";
import { toString as mdastToString } from "mdast-util-to-string";
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { type Processor, unified } from "unified";
import { EXIT, SKIP, visit } from "unist-util-visit";
import { z } from "zod";
import { createAnchors } from "./anchors.ts";
import { type Language, localized } from "./localized.ts";

/** Images in Markdown are uploads: `![Alt](upload:<id>)`. */
export const UPLOAD_URL = /^upload:([0-9a-f]{24})$/;

export const MARKDOWN_MAX_LENGTH = 20_000;

/** An upload as the API resolves it; the same shape as its `PublicImage`. */
export type ResolvedImage = {
  url: string;
  width: number;
  height: number;
  color: string | null;
  variants: { width: number; url: string }[];
};

export type RenderOptions = {
  language: Language;
  /** The uploads the source refers to, by id; an image without one is left out. */
  images: Record<string, ResolvedImage>;
  /** Shared with the page's heading blocks; a new one per call if left out. */
  anchors?: (text: string) => string;
  /** Links to other hosts open in a new tab. */
  siteUrl: string;
  /** `sizes` of inline images; the reading column by default. */
  imageSizes?: string;
  /**
   * Prefix of the footnotes' ids. Each Markdown block of a page needs its own, or two blocks with
   * `[^1]` share an id; the API passes the block's id.
   */
  idPrefix?: string;
};

/** The 80ch column in rem, as `IMAGE_SIZES.text` in `@jg/blocks/image`. */
const COLUMN_SIZES = "(min-width: 2560px) 60rem, (min-width: 48rem) 48rem, 100vw";

const FOOTNOTES: Record<Language, { label: string; back: string }> = {
  de: { label: "Fußnoten", back: "Zurück zum Text" },
  en: { label: "Footnotes", back: "Back to content" },
};

/** A Markdown text in both languages; publishing also needs every image in it to have alt text. */
export function localizedMarkdown(options: { required?: boolean } = {}) {
  return localized(z.string().max(MARKDOWN_MAX_LENGTH), { ...options, markdown: true });
}

function parser() {
  return unified().use(remarkParse).use(remarkGfm).use(remarkNoIndentedCode);
}

/**
 * Four spaces do not make code, only fences do: pasted text often has them by accident, and a table
 * would lose its header to a code block. The editor in the dashboard leaves it out as well.
 */
function remarkNoIndentedCode(this: Processor) {
  const data = this.data();
  (data.micromarkExtensions ??= []).push({ disable: { null: ["codeIndented"] } });
}

/**
 * The images of a source with their alt text, in order, references (`![a][logo]`) included.
 * Images that are not uploads are skipped: the website shows nothing from elsewhere.
 */
export function markdownImages(source: string): { id: string; alt: string }[] {
  const tree = parser().parse(source);
  const definitions = new Map<string, string>();
  visit(tree, "definition", (node) => {
    definitions.set(node.identifier, node.url);
  });
  const images: { id: string; alt: string }[] = [];
  visit(tree, (node) => {
    if (node.type !== "image" && node.type !== "imageReference") return;
    const url = node.type === "image" ? node.url : definitions.get(node.identifier);
    const id = url?.match(UPLOAD_URL)?.[1];
    if (id) images.push({ id, alt: mdastToString(node).trim() });
  });
  return images;
}

/** Whether a source has any image, from wherever: for texts that cannot show one. */
export function hasMarkdownImages(source: string): boolean {
  let found = false;
  visit(parser().parse(source), ["image", "imageReference"], () => {
    found = true;
    return EXIT;
  });
  return found;
}

/** The uploads a source refers to, each once, for `uploads.sync`. */
export function markdownUploads(source: string): string[] {
  return [...new Set(markdownImages(source).map((image) => image.id))];
}

/**
 * Markdown as safe HTML for the website and the preview. Raw HTML and unsafe links are removed
 * by `rehype-sanitize` before anything is added; after it come the image variants, heading
 * anchors, link targets and the scroll box around tables. Headings move down one level, because
 * the page title is the only H1.
 */
export function renderMarkdown(source: string, options: RenderOptions): string {
  const footnotes = FOOTNOTES[options.language];
  const idPrefix = options.idPrefix ?? "user-content-";
  const file = parser()
    .use(remarkDemoteHeadings)
    .use(remarkRehype, {
      clobberPrefix: idPrefix,
      footnoteLabel: footnotes.label,
      footnoteBackLabel: footnotes.back,
    })
    .use(rehypeSanitize, SANITIZE_SCHEMA)
    .use(rehypeContent, { ...options, idPrefix })
    .use(rehypeStringify)
    .processSync(source);
  return String(file);
}

/**
 * GitHub's schema with `upload:` as the one source of images. Ids are not prefixed again: raw HTML
 * never gets through, so the only ids are the footnotes', which `remark-rehype` already prefixes
 * with `user-content-`, and the heading anchors added afterwards.
 */
const SANITIZE_SCHEMA: SanitizeSchema = {
  ...defaultSchema,
  clobber: [],
  protocols: { ...defaultSchema.protocols, src: ["upload"] },
};

function remarkDemoteHeadings() {
  return (tree: MdastRoot) => {
    visit(tree, "heading", (node) => {
      node.depth = Math.min(node.depth + 1, 6) as typeof node.depth;
    });
  };
}

/** The one id `remark-rehype` does not prefix: the label of the footnotes. */
const FOOTNOTE_LABEL = "footnote-label";

function rehypeContent(options: RenderOptions & { idPrefix: string }) {
  const anchors = options.anchors ?? createAnchors(options.language);
  const site = new URL(options.siteUrl).host;
  return (tree: HastRoot) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.properties.id === FOOTNOTE_LABEL) {
        node.properties.id = options.idPrefix + FOOTNOTE_LABEL;
      }
      if (node.properties.ariaDescribedBy !== undefined) {
        node.properties.ariaDescribedBy = [options.idPrefix + FOOTNOTE_LABEL];
      }
      if (node.tagName === "img") {
        const image = imageOf(node, options.images);
        if (!image) {
          parent!.children.splice(index!, 1);
          return [SKIP, index!];
        }
        Object.assign(node.properties, imageProperties(image, options.imageSizes ?? COLUMN_SIZES));
      } else if (/^h[2-6]$/.test(node.tagName) && node.properties.id === undefined) {
        node.properties.id = anchors(hastToString(node));
      } else if (node.tagName === "a" && isExternal(node.properties.href, site)) {
        node.properties.target = "_blank";
        node.properties.rel = ["noopener", "noreferrer"];
      } else if (node.tagName === "table" && !isScrollBox(parent)) {
        const box: Element = {
          type: "element",
          tagName: "div",
          properties: { dataScrollX: "" },
          children: [node],
        };
        parent!.children[index!] = box as ElementContent;
        // Again from the box, so the images and links in the cells get their turn too.
        return [SKIP, index!];
      }
      return undefined;
    });
  };
}

/** The box a table was already put into. */
function isScrollBox(node: HastRoot | Element | undefined): boolean {
  return node?.type === "element" && node.properties.dataScrollX !== undefined;
}

function imageOf(node: Element, images: Record<string, ResolvedImage>): ResolvedImage | undefined {
  const id = String(node.properties.src ?? "").match(UPLOAD_URL)?.[1];
  return id ? images[id] : undefined;
}

function imageProperties(image: ResolvedImage, sizes: string): Element["properties"] {
  return {
    src: image.url,
    srcSet: image.variants.map((variant) => `${variant.url} ${variant.width}w`).join(", "),
    sizes,
    width: image.width,
    height: image.height,
    loading: "lazy",
    decoding: "async",
    ...(image.color ? { style: `background-color:${image.color}` } : {}),
  };
}

function isExternal(href: unknown, site: string): boolean {
  if (typeof href !== "string" || !/^https?:\/\//i.test(href) || !URL.canParse(href)) return false;
  return new URL(href).host !== site;
}
