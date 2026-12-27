/**
 * What search engines and link previews read, without Astro: meta tags, JSON-LD, the sitemap and
 * robots.txt. Every address is absolute, as they require.
 */
import { LOCALES, type Alternates, type Locale } from "../i18n/routes.ts";

export const SITE_NAME = "janne göbel";
/** Who the website is about, the author of everything on it. */
export const PERSON = "Janne Göbel";

/** The longest description search engines show in full. */
const DESCRIPTION_MAX = 160;

const OG_LOCALES: Record<Locale, string> = { de: "de_DE", en: "en_US" };

export type PageSeo = {
  title: string;
  description: string | null;
  /** The page in its language, absolute. */
  url: string;
  locale: Locale;
  /** A 1200 × 630 JPEG for link previews, absolute; null without one. */
  image: string | null;
  type: "website" | "article";
};

export type MetaTag = { name: string; content: string } | { property: string; content: string };

/** Description, Open Graph and Twitter in one list, in the order they go into `<head>`. */
export function metaTags(seo: PageSeo): MetaTag[] {
  const tags: MetaTag[] = [];
  if (seo.description) tags.push({ name: "description", content: seo.description });
  tags.push(
    { property: "og:type", content: seo.type },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:title", content: seo.title },
    { property: "og:url", content: seo.url },
    { property: "og:locale", content: OG_LOCALES[seo.locale] },
    ...LOCALES.filter((locale) => locale !== seo.locale).map((locale) => ({
      property: "og:locale:alternate",
      content: OG_LOCALES[locale],
    })),
  );
  if (seo.description) tags.push({ property: "og:description", content: seo.description });
  if (seo.image) {
    tags.push(
      { property: "og:image", content: seo.image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
    );
  }
  tags.push(
    { name: "twitter:card", content: seo.image ? "summary_large_image" : "summary" },
    { name: "twitter:title", content: seo.title },
  );
  if (seo.description) tags.push({ name: "twitter:description", content: seo.description });
  if (seo.image) tags.push({ name: "twitter:image", content: seo.image });
  return tags;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

/** Named and numeric entities as characters, in one go: the API's HTML writes `&` as `&#x26;`. */
const decodeEntities = (html: string) =>
  html.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|nbsp));/gi,
    (_, hex?: string, decimal?: string, name?: string) =>
      name
        ? ENTITIES[name.toLowerCase()]!
        : String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(decimal)),
  );

/**
 * Text of safe HTML for a description: without tags, footnote marks or line breaks, cut at a word
 * before 160 characters. Null when nothing is left.
 */
export function plainText(html: string, max = DESCRIPTION_MAX): string | null {
  const words = html
    .replace(/<sup[^>]*>.*?<\/sup>/gs, "")
    // Blocks part words, inline tags do not.
    .replace(
      /<\/?(?:p|h[1-6]|li|ul|ol|br|div|blockquote|pre|table|tr|td|th|figure|figcaption|hr|img)\b[^>]*>/g,
      " ",
    )
    .replace(/<[^>]+>/g, "");
  const text = decodeEntities(words).replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

/** An address of the website, absolute. */
export const absolute = (path: string, websiteUrl: string) => new URL(path, websiteUrl).href;

/** Home: the person and the website (`Person`, `WebSite`). */
export function homeJsonLd({
  url,
  locale,
  jobTitle,
  image,
}: {
  url: string;
  locale: Locale;
  jobTitle: string;
  image: string;
}) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Person",
      "@id": `${url}#person`,
      name: PERSON,
      url,
      image,
      jobTitle,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url,
      inLanguage: locale,
      author: { "@id": `${url}#person` },
    },
  ];
}

/** Contact: the page and the person it is about, with their profiles elsewhere (`sameAs`). */
export function contactJsonLd({
  title,
  url,
  home,
  locale,
  profiles,
}: {
  title: string;
  url: string;
  /** The home page in the page's language, absolute; it describes the same person. */
  home: string;
  locale: Locale;
  profiles: string[];
}) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "ContactPage",
      name: title,
      url,
      inLanguage: locale,
      mainEntity: {
        "@type": "Person",
        "@id": `${home}#person`,
        name: PERSON,
        url: home,
        ...(profiles.length > 0 && { sameAs: profiles }),
      },
    },
  ];
}

/** A subpage: the work (`CreativeWork`) and its place on the website (`BreadcrumbList`). */
export function subpageJsonLd({
  seo,
  home,
  collection,
  datePublished,
  dateModified,
}: {
  seo: PageSeo;
  /** The home page in the page's language, absolute. */
  home: string;
  collection: { name: string; url: string };
  datePublished: string | null;
  dateModified: string;
}) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: seo.title,
      headline: seo.title,
      url: seo.url,
      inLanguage: seo.locale,
      ...(seo.description && { description: seo.description }),
      ...(seo.image && { image: seo.image }),
      ...(datePublished && { datePublished }),
      dateModified,
      author: { "@type": "Person", name: PERSON, url: home },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: SITE_NAME, item: home },
        { name: collection.name, item: collection.url },
        { name: seo.title, item: seo.url },
      ].map((entry, index) => ({ "@type": "ListItem", position: index + 1, ...entry })),
    },
  ];
}

/** JSON-LD for a `<script>`: nothing in it can end the script or open a comment. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export type SitemapEntry = { alternates: Alternates; lastModifiedAt: string | null };

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * `sitemap.xml`: every page once per language, each with both languages and `x-default` as
 * alternates, as Google asks for translated pages.
 */
export function sitemapXml(entries: SitemapEntry[], websiteUrl: string): string {
  const urls = entries.flatMap(({ alternates, lastModifiedAt }) => {
    const links = [
      ...LOCALES.map((locale) => [locale as string, alternates[locale]] as const),
      ["x-default", alternates.de] as const,
    ]
      .map(
        ([hreflang, path]) =>
          `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeXml(absolute(path, websiteUrl))}"/>`,
      )
      .join("\n");
    return LOCALES.map((locale) =>
      [
        "  <url>",
        `    <loc>${escapeXml(absolute(alternates[locale], websiteUrl))}</loc>`,
        ...(lastModifiedAt ? [`    <lastmod>${lastModifiedAt}</lastmod>`] : []),
        links,
        "  </url>",
      ].join("\n"),
    );
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

/**
 * `robots.txt`: everything may be crawled but the draft mode's door and the development pages,
 * which have nothing for search engines; the sitemap says what there is.
 */
export function robotsTxt(websiteUrl: string): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /preview",
    "Disallow: /dev/",
    "",
    `Sitemap: ${absolute("/sitemap.xml", websiteUrl)}`,
    "",
  ].join("\n");
}
