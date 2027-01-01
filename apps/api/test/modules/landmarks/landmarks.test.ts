import { ObjectId } from "mongodb";
import t from "tap";
import { moduleApp } from "../../helpers/module.ts";
import { insertReady } from "../../helpers/uploads.ts";

const LOCATION = {
  label: "Brandenburger Tor",
  street: "Pariser Platz 1" as string | null,
  postcode: "10117" as string | null,
  city: "Berlin" as string | null,
  countryCode: "DE" as string | null,
  coordinates: { latitude: 52.5163, longitude: 13.3777 },
  providerId: "osm:W518071791" as string | null,
};
const LANDMARK = {
  name: { de: "Brandenburger Tor", en: "Brandenburg Gate" },
  location: LOCATION,
  date: "2026-09-14" as string | null,
  tags: ["berlin"],
};
const ALT = { de: "Beschreibung", en: "Description" };
const imagesOf = (...ids: string[]) => ids.map((image) => ({ image, alt: ALT }));

type Images = { images: { image: { id: string } }[] };
const idsOf = ({ images }: Images) => images.map(({ image }) => image.id);

t.test("a landmark is saved, shown at once, replaced and deleted", async (t) => {
  const { data, answer, published, upload, usageOf, purges, audited } = await moduleApp(t);
  const [first, second] = [await upload("image"), await upload("image")];
  const created = await data("POST", "/landmarks", {
    ...LANDMARK,
    images: imagesOf(first, second),
  });
  t.match(created, { ...LANDMARK, images: [{ image: { id: first, width: 960 }, alt: ALT }, {}] });

  const [shown] = (await published("/landmarks")).landmarks;
  const { providerId: _, ...location } = LOCATION;
  t.match(shown, { id: created.id, ...LANDMARK, location, images: [{ alt: ALT }, { alt: ALT }] });
  t.notOk("providerId" in shown.location);
  t.notOk("id" in shown.images[0].image, "no upload id for the website");
  t.notOk("createdAt" in shown);

  const changes = {
    name: { de: "See", en: "Lake" },
    location: {
      label: "See",
      street: null,
      postcode: null,
      city: null,
      countryCode: null,
      coordinates: { latitude: -90, longitude: 180 },
      providerId: null,
    },
    date: null,
    tags: [],
    images: imagesOf(second),
  };
  const updated = await data("PUT", `/landmarks/${created.id}`, changes);
  t.match(updated, { ...changes, id: created.id, images: [{ image: { id: second } }] });
  t.same(updated.location, changes.location, "by hand, name and coordinates are enough");
  t.equal(updated.createdAt, created.createdAt);
  t.same([await usageOf(first), await usageOf(second)], ["released", "attached"]);

  await data("DELETE", `/landmarks/${created.id}`);
  t.equal(await usageOf(second), "released");
  t.same(await data("GET", "/landmarks"), []);
  t.same(await published("/landmarks"), { landmarks: [] });
  t.equal(purges(), 3, "every change empties the website's cache");
  t.same(await audited(), ["landmark.deleted"], "only deleting is worth the log");

  for (const id of [created.id, "nonsense"]) {
    const missing = { status: 404, message: "landmark_not_found" };
    const input = { ...LANDMARK, images: imagesOf(first) };
    t.same(await answer("PUT", `/landmarks/${id}`, input), missing);
    t.same(await answer("DELETE", `/landmarks/${id}`), missing);
  }
  t.equal(purges(), 3, "a refused change does not");
});

t.test("images keep the order they were sent in", async (t) => {
  const { data, published, upload } = await moduleApp(t);
  const [a, b, c] = [await upload("image"), await upload("image"), await upload("image")];
  const { id, ...created } = await data("POST", "/landmarks", {
    ...LANDMARK,
    images: imagesOf(c, a, b),
  });
  t.same(idsOf(created as Images), [c, a, b]);

  const images = [b, c, a].map((image, index) => ({
    image,
    alt: { de: `Bild ${index}`, en: `Image ${index}` },
  }));
  t.same(idsOf(await data("PUT", `/landmarks/${id}`, { ...LANDMARK, images })), [b, c, a]);
  t.same(idsOf((await data("GET", "/landmarks"))[0]), [b, c, a]);
  t.same(
    (await published("/landmarks")).landmarks[0].images.map(
      ({ alt }: { alt: typeof ALT }) => alt.en,
    ),
    ["Image 0", "Image 1", "Image 2"],
    "each with its own alt text",
  );
});

t.test("landmarks come newest first, those without a date at the end", async (t) => {
  const { data, published, upload } = await moduleApp(t);
  const images = imagesOf(await upload("image"));
  for (const [name, date] of [
    ["undated", null],
    ["old", "2019-05-01"],
    ["new", "2026-09-14"],
    ["undated, added later", null],
    ["new, added later", "2026-09-14"],
  ] as const) {
    await data("POST", "/landmarks", { ...LANDMARK, name: { de: name, en: name }, date, images });
  }
  const names = (landmarks: (typeof LANDMARK)[]) => landmarks.map(({ name }) => name.en);
  const expected = ["new, added later", "new", "old", "undated, added later", "undated"];
  t.same(names(await data("GET", "/landmarks")), expected);
  t.same(names((await published("/landmarks")).landmarks), expected);
});

t.test("half a landmark is refused, and the issue names the field", async (t) => {
  const { data, answer, upload, purges } = await moduleApp(t);
  const image = await upload("image");
  const at = (coordinates: object) => ({ location: { ...LOCATION, coordinates } });
  const cases: [string, object, string, string?][] = [
    ["one language", { name: { de: "Ort", en: " " } }, "name.en", "required"],
    ["no location", { location: undefined }, "location"],
    ["a location without a label", { location: { ...LOCATION, label: "" } }, "location.label"],
    ["no coordinates", { location: { ...LOCATION, coordinates: null } }, "location.coordinates"],
    [
      "a latitude beyond the pole",
      at({ latitude: 90.1, longitude: 0 }),
      "location.coordinates.latitude",
    ],
    [
      "a longitude there is not",
      at({ latitude: 0, longitude: -180.1 }),
      "location.coordinates.longitude",
    ],
    ["a day there is not", { date: "2026-02-30" }, "date"],
    ["a tag twice", { tags: ["Berlin", "berlin"] }, "tags", "tag_duplicate"],
    ["no image", { images: [] }, "images", "required"],
    ["too many images", { images: Array(61).fill(imagesOf(image)[0]) }, "images"],
    ["an image that is no id", { images: imagesOf("x") }, "images.0.image"],
    [
      "an image without English alt text",
      { images: [{ image, alt: { de: "Bild", en: "" } }] },
      "images.0.alt.en",
      "required",
    ],
  ];
  for (const [name, changes, path, code] of cases) {
    t.match(
      await answer("POST", "/landmarks", { ...LANDMARK, images: imagesOf(image), ...changes }),
      { status: 400, message: "validation_failed", issues: [{ path, ...(code && { code }) }] },
      name,
    );
  }
  t.same(await data("GET", "/landmarks"), []);
  t.equal(purges(), 0);
});

t.test("every image has to be a ready upload for content; else nothing is saved", async (t) => {
  const { app, storage, data, answer, upload, usageOf } = await moduleApp(t);
  const image = await upload("image");
  const pending = await insertReady(app, storage, { state: "processing" });
  const refused = (id: string) =>
    answer("POST", "/landmarks", { ...LANDMARK, images: imagesOf(image, id) });
  t.match(await refused("0".repeat(24)), { status: 404, message: "upload_not_found" });
  t.match(await refused(await upload("logo")), { status: 404, message: "upload_not_found" });
  t.match(await refused(pending.id), { status: 409, message: "upload_not_ready" });
  t.same(await data("GET", "/landmarks"), []);
  t.equal(await usageOf(image), "unattached");
});

t.test("an image that got lost is left out; the landmark still shows", async (t) => {
  const { app, data, published, upload } = await moduleApp(t);
  const [lost, kept] = [await upload("image"), await upload("image")];
  await data("POST", "/landmarks", { ...LANDMARK, images: imagesOf(lost, kept) });
  await app.mongo.database.collection("uploads").deleteOne({ _id: new ObjectId(lost) });
  t.same(idsOf((await data("GET", "/landmarks"))[0]), [kept]);
  t.equal((await published("/landmarks")).landmarks[0].images.length, 1);
});
