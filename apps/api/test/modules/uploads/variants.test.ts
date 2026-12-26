import sharp from "sharp";
import t from "tap";
import { IMAGE_TYPES, UPLOAD_PURPOSES } from "../../../src/modules/uploads/purposes.ts";
import {
  detectImageType,
  OG_SIZE,
  renderVariants,
  variantWidths,
} from "../../../src/modules/uploads/variants.ts";
import { solid } from "../../helpers/uploads.ts";

const WIDTHS = [64, 128, 256];
const rules = { types: IMAGE_TYPES, widths: WIDTHS };

t.test("the content widths cover the reference devices", async (t) => {
  t.same(UPLOAD_PURPOSES.image.widths, [480, 960, 1440, 1920, 2560, 3840]);
  t.same(UPLOAD_PURPOSES.image.types, ["image/jpeg", "image/png", "image/webp", "image/avif"]);
  t.equal(UPLOAD_PURPOSES.image.maxBytes, 30 * 1024 * 1024);
});

t.test("variantWidths never upscales and keeps the own width of small images", async (t) => {
  const cases: [number, number[]][] = [
    [2000, [64, 128, 256]],
    [256, [64, 128, 256]],
    [200, [64, 128, 200]],
    [64, [64]],
    [20, [20]],
  ];
  for (const [width, expected] of cases) t.same(variantWidths(width, WIDTHS), expected, `${width}`);
});

t.test("detectImageType reads the first bytes", async (t) => {
  const image = solid(5, 5);
  t.equal(detectImageType(await image.clone().jpeg().toBuffer()), "image/jpeg");
  t.equal(detectImageType(await image.clone().png().toBuffer()), "image/png");
  t.equal(detectImageType(await image.clone().webp().toBuffer()), "image/webp");
  t.equal(detectImageType(await image.clone().avif().toBuffer()), "image/avif");
  t.equal(detectImageType(await image.clone().gif().toBuffer()), null, "GIF");
  t.equal(
    detectImageType(await image.clone().heif({ compression: "av1" }).toBuffer()),
    "image/avif",
  );

  const iso = (major: string, ...compatible: string[]) => {
    const brands = [major, "\0\0\0\0", ...compatible].join("");
    const box = Buffer.alloc(8 + brands.length);
    box.writeUInt32BE(box.length, 0);
    box.write(`ftyp${brands}`, 4, "latin1");
    return box;
  };
  t.equal(detectImageType(iso("heic", "mif1", "heic")), null, "HEIC");
  t.equal(detectImageType(iso("mif1", "mif1", "avif")), "image/avif", "AVIF as a compatible brand");
  t.equal(detectImageType(iso("mp42", "isom")), null, "a video");
  t.equal(detectImageType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), null, "SVG");
  t.equal(detectImageType(Buffer.from("RIFF0000WAVE")), null, "a sound");
  t.equal(detectImageType(Buffer.from([0xff])), null);
  t.equal(detectImageType(new Uint8Array()), null);
});

t.test("renders every accepted type as WebP with its dominant color", async (t) => {
  const image = solid(300, 150, "#336699");
  for (const [type, file] of [
    ["JPEG", await image.clone().jpeg().toBuffer()],
    ["PNG", await image.clone().png().toBuffer()],
    ["WebP", await image.clone().webp().toBuffer()],
    ["AVIF", await image.clone().avif().toBuffer()],
  ] as const) {
    const { variants, color } = await renderVariants(file, rules);
    t.same(
      variants.map(({ width, height }) => [width, height]),
      [
        [64, 32],
        [128, 64],
        [256, 128],
      ],
      `${type} keeps its proportions`,
    );
    for (const variant of variants) {
      t.match(await sharp(variant.body).metadata(), { format: "webp", width: variant.width });
    }
    // Lossy formats shift a color by a few steps; sharp's dominant color is in bins of 16.
    t.match(color, /^#[0-9a-f]{6}$/, `${type} has a color`);
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color!.slice(i, i + 2), 16));
    t.ok(
      Math.abs(r! - 0x33) <= 16 && Math.abs(g! - 0x66) <= 16 && Math.abs(b! - 0x99) <= 16,
      `${type}: ${color}`,
    );
  }
});

t.test("keeps transparency", async (t) => {
  const png = await sharp({
    create: { width: 80, height: 80, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
  const { variants, color } = await renderVariants(png, rules);
  t.equal((await sharp(variants[0]!.body).metadata()).hasAlpha, true);
  t.equal(color, null, "no fill that would show through");
});

t.test("turns photos upright and removes their metadata, the place included", async (t) => {
  const photo = await solid(300, 200)
    .withExif({
      IFD0: { Make: "Camera", Model: "Phone" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "52/1 31/1 12/1",
        GPSLongitudeRef: "E",
        GPSLongitude: "13/1 24/1 18/1",
      },
    })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const original = await sharp(photo).metadata();
  t.ok(original.exif, "the original has metadata");
  t.match(original.exif!.toString("latin1"), "Phone");

  const largest = (await renderVariants(photo, { ...rules, widths: [1000] })).variants.at(-1)!;
  const metadata = await sharp(largest.body).metadata();
  t.match(metadata, { width: 200, height: 300 });
  t.same([largest.width, largest.height], [200, 300]);
  t.equal(metadata.exif, undefined);
  t.equal(metadata.icc, undefined);
  t.equal(metadata.xmp, undefined);
  t.equal(metadata.orientation, undefined);
  t.notMatch(
    Buffer.from(largest.body).toString("latin1"),
    "Phone",
    "nothing of the camera is left",
  );
});

t.test("the link preview is a 1200 × 630 JPEG without metadata, on white", async (t) => {
  t.same(OG_SIZE, { width: 1200, height: 630 });
  t.equal(UPLOAD_PURPOSES.image.og, true, "content images get one");
  const photo = await solid(300, 200)
    .withExif({ IFD0: { Make: "Camera", Model: "Phone" } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const { og } = await renderVariants(photo, { ...rules, og: true });
  const metadata = await sharp(og!).metadata();
  t.match(metadata, { format: "jpeg", width: 1200, height: 630 }, "small images grow to fill it");
  t.equal(metadata.exif, undefined);
  t.equal(metadata.icc, undefined);
  t.equal(metadata.xmp, undefined);
  t.notMatch(Buffer.from(og!).toString("latin1"), "Phone");

  const transparent = await sharp({
    create: { width: 80, height: 80, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();
  const { dominant } = await sharp(
    (await renderVariants(transparent, { ...rules, og: true })).og!,
  ).stats();
  t.same(dominant, { r: 248, g: 248, b: 248 }, "white where it was transparent");

  t.equal((await renderVariants(photo, rules)).og, null, "only when the purpose asks");
});

t.test("rejects files that are not an accepted image", async (t) => {
  const notAnImage = { name: "UnusableImageError", failure: "not_an_image" };
  const png = await solid(50, 50).png().toBuffer();

  await t.rejects(renderVariants(Buffer.from("not an image"), rules), notAnImage, "text");
  await t.rejects(renderVariants(Buffer.from("<svg/>"), rules), notAnImage, "SVG");
  await t.rejects(renderVariants(await solid(5, 5).gif().toBuffer(), rules), notAnImage, "GIF");
  await t.rejects(renderVariants(png.subarray(0, 60), rules), notAnImage, "cut off");
  await t.rejects(renderVariants(png, { ...rules, types: ["image/jpeg"] }), notAnImage, "PNG only");
  await t.rejects(
    renderVariants(Buffer.concat([png.subarray(0, 8), Buffer.from("<svg/>")]), rules),
    notAnImage,
    "a PNG signature with something else behind it",
  );
});

t.test("rejects images that are too large", async (t) => {
  const tooLarge = { name: "UnusableImageError", failure: "image_too_large" };
  const limits = { maxPixels: 10_000, maxSide: 200 };

  await t.rejects(
    renderVariants(await solid(101, 100).png().toBuffer(), rules, limits),
    tooLarge,
    "pixels",
  );
  await t.rejects(
    renderVariants(await solid(10, 201).png().toBuffer(), rules, limits),
    tooLarge,
    "a side",
  );
  t.ok(await renderVariants(await solid(100, 100).png().toBuffer(), rules, limits), "at the limit");
  await t.rejects(
    renderVariants(await solid(10, 16_384).png({ compressionLevel: 9 }).toBuffer(), rules),
    tooLarge,
    "too long for WebP, with the real limits",
  );
});

t.test("logos and profile images get small variants and no link preview", async (t) => {
  for (const purpose of ["logo", "profile-image"] as const) {
    const { widths, og, types, maxBytes } = UPLOAD_PURPOSES[purpose];
    t.ok(widths.at(-1)! < 1000, purpose);
    t.equal(og, false);
    // The dashboard names one limit for every image.
    t.same([types, maxBytes], [UPLOAD_PURPOSES.image.types, UPLOAD_PURPOSES.image.maxBytes]);
  }
});
