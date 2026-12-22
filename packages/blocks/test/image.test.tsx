import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { IMAGE_SIZES, Image, type ImageData } from "../src/image.tsx";

const IMAGE: ImageData = {
  url: "https://s3.example.test/b/1920-x.webp",
  width: 1920,
  height: 1080,
  color: "#336699",
  variants: [
    { width: 480, url: "https://s3.example.test/b/480-x.webp" },
    { width: 960, url: "https://s3.example.test/b/960-x.webp" },
    { width: 1920, url: "https://s3.example.test/b/1920-x.webp" },
  ],
};

/** The attributes of the one element, in the order React writes them. */
function attributes(html: string): Record<string, string> {
  assert.match(html, /^<img [^>]*\/>$/);
  return Object.fromEntries(
    [...html.matchAll(/([a-zA-Z]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]),
  );
}

test("offers every variant, smallest first, for the caller's sizes", () => {
  const img = attributes(
    renderToStaticMarkup(<Image image={IMAGE} alt="Ein Hafen" sizes={IMAGE_SIZES.text} />),
  );
  assert.equal(
    img.srcSet,
    "https://s3.example.test/b/480-x.webp 480w, https://s3.example.test/b/960-x.webp 960w, https://s3.example.test/b/1920-x.webp 1920w",
  );
  assert.equal(img.sizes, IMAGE_SIZES.text);
  assert.equal(img.src, IMAGE.url, "the largest for browsers without srcset");
  assert.equal(img.alt, "Ein Hafen");
});

test("keeps its place and color while it loads, lazily", () => {
  const img = attributes(
    renderToStaticMarkup(<Image image={IMAGE} alt="" sizes="100vw" className="w-full" />),
  );
  assert.equal(img.width, "1920");
  assert.equal(img.height, "1080");
  assert.equal(img.style, "background-color:#336699");
  assert.equal(img.loading, "lazy");
  assert.equal(img.decoding, "async");
  assert.equal(img.class, "w-full");
  assert.equal(img.alt, "", "decoration says so");
  assert.equal(img.fetchPriority, undefined);
});

test("the first image of a page loads at once, preloaded in the head", () => {
  const html = renderToStaticMarkup(<Image image={IMAGE} alt="" sizes="100vw" priority />);
  // React hoists the preload into the document's head; alone, it comes first.
  const [preload, element] = html.split(/(?=<img )/);
  assert.match(
    preload!,
    /^<link rel="preload" as="image" imageSrcSet="[^"]+ 480w, [^"]+" imageSizes="100vw" fetchPriority="high"\/>$/,
  );
  const img = attributes(element!);

  assert.equal(img.loading, "eager");
  assert.equal(img.fetchPriority, "high");
});

test("an image with transparency gets no fill that would show through", () => {
  const img = attributes(
    renderToStaticMarkup(<Image image={{ ...IMAGE, color: null }} alt="" sizes="100vw" />),
  );
  assert.equal(img.style, undefined);
});

test("the sizes of the three widths", () => {
  assert.deepEqual(IMAGE_SIZES, {
    text: "(min-width: 2560px) 60rem, (min-width: 48rem) 48rem, 100vw",
    wide: "(min-width: 2560px) 90rem, (min-width: 72rem) 72rem, 100vw",
    full: "100vw",
  });
});
