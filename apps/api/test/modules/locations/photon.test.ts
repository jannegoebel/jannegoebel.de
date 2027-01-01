import t from "tap";
import { createPhotonSearch } from "../../../src/modules/locations/photon.ts";
import { LocationSchema } from "../../../src/schemas/location.ts";
import { collection, fakePhoton, feature } from "../../helpers/photon.ts";

async function setUp(test: Parameters<typeof fakePhoton>[0], timeoutMs = 1_000) {
  const photon = await fakePhoton(test);
  return { photon, search: createPhotonSearch({ url: photon.url, timeoutMs }) };
}

t.test("asks Photon without saying who asks", async (t) => {
  const { photon, search } = await setUp(t);
  await search("straße 5 & q=x#y", "en");
  t.match(photon.requests, [
    { path: "/api", query: { q: "straße 5 & q=x#y", lang: "en", limit: "20" } },
  ]);
  const { headers } = photon.requests[0]!;
  t.equal(headers["user-agent"], "location-search/1.0");
  t.notOk(headers.cookie ?? headers.referer ?? headers.origin);
});

t.test("a hit becomes a Location that can be saved as it is", async (t) => {
  const { photon, search } = await setUp(t);
  const none = undefined;
  const cases: [string, Record<string, unknown>, object][] = [
    [
      "a sight with an address",
      {},
      {
        label: "Brandenburger Tor",
        street: "Pariser Platz 1",
        postcode: "10117",
        city: "Berlin",
        countryCode: "DE",
        coordinates: { latitude: 52.5163, longitude: 13.3777 },
        providerId: "osm:W518071791",
      },
    ],
    [
      "an address without a name",
      { name: none },
      { label: "Pariser Platz 1", street: "Pariser Platz 1", city: "Berlin" },
    ],
    [
      "a street",
      { type: "street", name: "Hauptstraße", street: none, housenumber: none },
      { label: "Hauptstraße", street: "Hauptstraße", city: "Berlin" },
    ],
    [
      "a town, which Photon names only once",
      { type: "city", name: "Husum", street: none, housenumber: none, city: none },
      { label: "Husum", street: null, city: "Husum" },
    ],
    [
      "a lake without a city",
      {
        osm_type: "R",
        osm_id: 1156846,
        type: "other",
        name: "Bodensee",
        street: none,
        housenumber: none,
        postcode: none,
        city: none,
      },
      {
        label: "Bodensee",
        street: null,
        postcode: null,
        city: null,
        countryCode: "DE",
        providerId: "osm:R1156846",
      },
    ],
    [
      "the sea without a country",
      { name: "Nordsee", street: none, housenumber: none, city: none, countrycode: none },
      { label: "Nordsee", countryCode: null },
    ],
    [
      "only a city",
      { name: none, street: none, housenumber: none },
      { label: "Berlin", city: "Berlin" },
    ],
    ["a house number without a street", { street: none }, { street: null }],
    ["a country in small letters", { countrycode: "at" }, { countryCode: "AT" }],
  ];
  for (const [label, properties, expected] of cases) {
    photon.answerWith({ body: collection(feature(properties)) });
    const [hit, ...others] = await search("query", "de");
    t.match(hit, expected, label);
    t.same(others, []);
    t.same(LocationSchema.parse(hit), hit, `${label} passes the check of a landmark`);
  }
});

t.test("skips what it does not understand or cannot name", async (t) => {
  const { photon, search } = await setUp(t);
  photon.answerWith({
    body: collection(
      feature({ name: undefined, street: undefined, city: undefined }),
      feature({ osm_id: "518071791" }),
      feature({}, ["13.4", "52.5"]),
      feature({}, [13.4, 152.5]),
      feature({}, null),
      {},
      null,
      feature({ osm_id: 1 }),
    ),
  });
  t.same(
    (await search("query", "de")).map(({ providerId }) => providerId),
    ["osm:W1"],
  );
});

t.test("shows a place once and at most 8", async (t) => {
  const { photon, search } = await setUp(t);
  const ids = async (...features: object[]) => {
    photon.answerWith({ body: collection(...features) });
    return (await search("query", "de")).map(({ providerId }) => providerId);
  };
  t.same(
    await ids(feature({ osm_id: 1 }), feature({ osm_id: 2 })),
    ["osm:W1"],
    "two hits that read the same: the better one wins",
  );
  t.same(
    await ids(feature({ osm_id: 1 }), feature({ osm_id: 1, street: undefined })),
    ["osm:W1"],
    "one object that is a peak and a viewpoint",
  );
  const lake = { type: "other", name: "Schwarzsee", city: undefined };
  t.same(
    await ids(feature({ ...lake, osm_id: 1 }), feature({ ...lake, osm_id: 2 }, [7.7, 45.9])),
    ["osm:W1", "osm:W2"],
    "without a city they may be two lakes",
  );

  const many = Array.from({ length: 20 }, (_, index) =>
    feature({ osm_id: index + 1, housenumber: String(index) }),
  );
  t.equal((await ids(...many)).length, 8);
  t.same(await ids(), [], "nothing found is an empty list");
});

t.test("fails on anything unexpected", async (t) => {
  const { photon, search } = await setUp(t);
  for (const answer of [
    { status: 429 },
    { status: 500, body: "oops" },
    { status: 302, headers: { location: "/elsewhere" } },
    { body: "<html>" },
    { body: {} },
    { body: { features: "none" } },
  ]) {
    photon.answerWith(answer);
    await t.rejects(search("query", "de"), JSON.stringify(answer));
  }
  t.equal(photon.requests.length, 6, "a redirect is not followed");
});

t.test("gives up on a slow answer, also when it stops halfway", async (t) => {
  const { photon, search } = await setUp(t, 100);
  for (const answer of ["silent", "halfway"] as const) {
    photon.answerWith(answer);
    await t.rejects(search("query", "de"), { name: "TimeoutError" }, answer);
  }
});
