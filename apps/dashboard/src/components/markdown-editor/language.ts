import {
  defineLanguageFacet,
  HighlightStyle,
  Language,
  syntaxHighlighting,
} from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { styleTags, Tag, tags } from "@lezer/highlight";
import { GFM, parser } from "@lezer/markdown";

// The parser directly instead of `@codemirror/lang-markdown`, which brings HTML, CSS and
// JavaScript along (180 kB instead of 106 kB) for languages this field never highlights.

/** An image's alt text: Lezer gives images the tag of links, but it is plain text here. */
const altText = Tag.define();

const markdown = new Language(
  defineLanguageFacet({}),
  parser.configure([
    GFM,
    // As on the website: an indent does not make code (see `renderMarkdown`).
    { props: [styleTags({ "Image/...": altText })], remove: ["IndentedCode"] },
  ]),
  [],
  "markdown",
);

// Later rules win where several apply: the characters of the syntax stay grey in a heading, too.
const colors = HighlightStyle.define([
  { tag: tags.heading, fontWeight: "700" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, color: "var(--primary-ink)" },
  { tag: altText, color: "var(--foreground)" },
  { tag: tags.monospace, backgroundColor: "var(--muted)" },
  {
    tag: [tags.processingInstruction, tags.url, tags.contentSeparator, tags.labelName],
    color: "var(--muted-foreground)",
  },
]);

export const markdownLanguage: Extension = [markdown, syntaxHighlighting(colors)];
