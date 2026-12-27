import assert from "node:assert/strict";
import { test } from "node:test";
import {
  absolute,
  contactJsonLd,
  homeJsonLd,
  jsonLdScript,
  metaTags,
  type PageSeo,
  plainText,
  robotsTxt,
  sitemapXml,
  subpageJsonLd,
} from "../src/lib/seo.ts";

const SITE = "https://jannegoebel.de";
const seo: PageSeo = {
  title: "Personal v2",
  description: "Die zweite Version meiner Website.",
  url: `${SITE}/projekte/personal-v2`,
  locale: "de",
  image: `${SITE}/uploads/og.jpg`,
  type: "article",
};

const content = (tags: ReturnType<typeof metaTags>, key: string) =>
  tags.find((tag) => ("name" in tag ? tag.name : tag.property) === key)?.content;

test("a page with image and description has OG and Twitter tags for both", () => {
  const tags = metaTags(seo);
  assert.equal(content(tags, "description"), seo.description);
  assert.equal(content(tags, "og:type"), "article");
  assert.equal(content(tags, "og:url"), seo.url);
  assert.equal(content(tags, "og:locale"), "de_DE");
  assert.equal(content(tags, "og:locale:alternate"), "en_US");
  assert.equal(content(tags, "og:image"), seo.image);
  assert.equal(content(tags, "og:image:width"), "1200");
  assert.equal(content(tags, "twitter:card"), "summary_large_image");
  assert.equal(content(tags, "twitter:description"), seo.description);
  assert.equal(content(tags, "twitter:image"), seo.image);
});

test("without image and description the tags say only what there is", () => {
  const tags = metaTags({ ...seo, description: null, image: null, locale: "en", type: "website" });
  assert.equal(content(tags, "description"), undefined);
  assert.equal(content(tags, "og:description"), undefined);
  assert.equal(content(tags, "og:image"), undefined);
  assert.equal(content(tags, "twitter:card"), "summary");
  assert.equal(content(tags, "og:locale"), "en_US");
  assert.equal(content(tags, "og:locale:alternate"), "de_DE");
});

test("a description from HTML is plain text, cut at a word", () => {
  assert.equal(
    plainText(
      '<p>Was ich <strong>baue</strong>&nbsp;&amp; <a href="/x">mache</a>.<sup><a>1</a></sup></p>',
    ),
    "Was ich baue & mache.",
  );
  assert.equal(plainText("<p>&lt;a&gt; &quot;b&quot; &#39;c&#x27;</p>"), `<a> "b" 'c'`);
  assert.equal(plainText("<p>Design &#x26; Code, a &#x3C; b</p>"), "Design & Code, a < b");
  assert.equal(plainText("<p>&#x26;lt;</p>"), "&lt;", "decoded once");
  assert.equal(plainText("<p> </p>"), null);
  assert.equal(plainText("eins zwei drei vier", 12), "eins zwei…");
  assert.equal(plainText("eins zwei, drei", 12), "eins zwei…");
  assert.equal(plainText("abcdefghijklmnop", 8), "abcdefg…");
  assert.ok(plainText("wort ".repeat(60))!.length <= 160);
});

test("home names the person and the website", () => {
  const [person, website] = homeJsonLd({
    url: `${SITE}/`,
    locale: "de",
    jobTitle: "Softwareentwickler",
    image: `${SITE}/avatar-mark.png`,
  });
  assert.deepEqual(person, {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": `${SITE}/#person`,
    name: "Janne Göbel",
    url: `${SITE}/`,
    image: `${SITE}/avatar-mark.png`,
    jobTitle: "Softwareentwickler",
  });
  assert.equal(website!["@type"], "WebSite");
  assert.deepEqual(website!.author, { "@id": `${SITE}/#person` });
});

test("contact names the person of the home page, with their profiles if there are any", () => {
  const contact = {
    title: "Contact",
    url: `${SITE}/en/contact`,
    home: `${SITE}/en`,
    locale: "en",
    profiles: ["https://github.com/example"],
  } as const;
  const [page] = contactJsonLd({ ...contact, profiles: [...contact.profiles] });
  assert.equal(page!["@type"], "ContactPage");
  assert.equal(page!.url, `${SITE}/en/contact`);
  assert.deepEqual(page!.mainEntity, {
    "@type": "Person",
    "@id": `${SITE}/en#person`,
    name: "Janne Göbel",
    url: `${SITE}/en`,
    sameAs: ["https://github.com/example"],
  });
  assert.ok(!("sameAs" in contactJsonLd({ ...contact, profiles: [] })[0]!.mainEntity));
});

test("a subpage is a work by the person, below home and its collection", () => {
  const collection = { name: "Projekte", url: `${SITE}/projekte` };
  const [work, breadcrumbs] = subpageJsonLd({
    seo,
    home: `${SITE}/`,
    collection,
    datePublished: "2026-12-19",
    dateModified: "2026-12-24T10:00:00.000Z",
  });
  assert.deepEqual(work, {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: "Personal v2",
    headline: "Personal v2",
    url: seo.url,
    inLanguage: "de",
    description: seo.description,
    image: seo.image,
    datePublished: "2026-12-19",
    dateModified: "2026-12-24T10:00:00.000Z",
    author: { "@type": "Person", name: "Janne Göbel", url: `${SITE}/` },
  });
  assert.deepEqual((breadcrumbs as { itemListElement: unknown[] }).itemListElement, [
    { "@type": "ListItem", position: 1, name: "janne göbel", item: `${SITE}/` },
    { "@type": "ListItem", position: 2, name: "Projekte", item: collection.url },
    { "@type": "ListItem", position: 3, name: "Personal v2", item: seo.url },
  ]);
  const [bare] = subpageJsonLd({
    seo: { ...seo, description: null, image: null },
    home: `${SITE}/`,
    collection,
    datePublished: null,
    dateModified: "2026-12-24T10:00:00.000Z",
  });
  assert.ok(!("description" in bare!) && !("image" in bare!) && !("datePublished" in bare!));
});

test("JSON-LD cannot end its script", () => {
  const script = jsonLdScript({ name: "</script><!-- & \u2028\u2029" });
  assert.ok(!script.includes("<") && !script.includes(">") && !script.includes("&"));
  assert.deepEqual(JSON.parse(script), { name: "</script><!-- & \u2028\u2029" });
});

test("the sitemap lists each page in both languages with their alternates", () => {
  const xml = sitemapXml(
    [
      { alternates: { de: "/", en: "/en" }, lastModifiedAt: null },
      {
        alternates: { de: "/projekte/a&b", en: "/en/projects/a-b" },
        lastModifiedAt: "2026-12-24T10:00:00.000Z",
      },
    ],
    SITE,
  );
  assert.equal((xml.match(/<url>/g) ?? []).length, 4);
  assert.match(xml, /<loc>https:\/\/jannegoebel\.de\/en<\/loc>/);
  assert.match(
    xml,
    /<loc>https:\/\/jannegoebel\.de\/projekte\/a&amp;b<\/loc>\n {4}<lastmod>2026-12-24T10:00:00\.000Z<\/lastmod>/,
  );
  assert.match(xml, /hreflang="x-default" href="https:\/\/jannegoebel\.de\/projekte\/a&amp;b"/);
  assert.match(xml, /hreflang="en" href="https:\/\/jannegoebel\.de\/en\/projects\/a-b"/);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
});

test("robots.txt keeps crawlers out of drafts and development pages, and points to the sitemap", () => {
  assert.equal(
    robotsTxt(SITE),
    `User-agent: *\nAllow: /\nDisallow: /preview\nDisallow: /dev/\n\nSitemap: ${SITE}/sitemap.xml\n`,
  );
  assert.equal(absolute("/en", SITE), `${SITE}/en`);
});
