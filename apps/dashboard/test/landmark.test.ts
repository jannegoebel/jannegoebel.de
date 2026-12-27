import assert from "node:assert/strict";
import { test } from "node:test";
import type { Landmark, Location } from "../src/lib/api/internal/types.gen.ts";
import {
  degrees,
  type LandmarkForm,
  landmarkForm,
  landmarkInput,
  landmarkProblems,
  type PlaceForm,
  withPlace,
} from "../src/lib/modules/landmark.ts";

const PLACE: Location = {
  label: "Beispielberg",
  street: null,
  postcode: null,
  city: null,
  countryCode: "DE",
  coordinates: { latitude: 47.5, longitude: 11.25 },
  providerId: "osm:N1",
};
const BY_HAND: Location = { ...PLACE, countryCode: null, providerId: null };
const both = (text: string) => ({ de: text, en: text });
const LANDMARK = {
  id: "a",
  name: { de: "Beispielberg", en: "Example mountain" },
  location: PLACE,
  date: "2026-09-14",
  tags: ["berg"],
  images: [
    { image: { id: "one" }, alt: { de: "Gipfel", en: "Summit" } },
    { image: { id: "two" }, alt: { de: "Tal", en: "Valley" } },
  ],
  createdAt: "2026-12-26T10:00:00.000Z",
  updatedAt: "2026-12-26T10:00:00.000Z",
} as Landmark;

const form = (change: Partial<LandmarkForm> = {}): LandmarkForm => ({
  ...landmarkForm(LANDMARK),
  ...change,
});
const byHand = (latitude: string, longitude: string): PlaceForm => ({
  location: null,
  byHand: true,
  latitude,
  longitude,
});
const problems = (value: LandmarkForm) =>
  landmarkProblems(value).map(({ path, code }) => `${path} ${code}`);

test("a landmark goes through the form unchanged", () => {
  assert.deepEqual(landmarkInput(form()), {
    name: LANDMARK.name,
    location: PLACE,
    date: "2026-09-14",
    tags: ["berg"],
    images: [
      { image: "one", alt: { de: "Gipfel", en: "Summit" } },
      { image: "two", alt: { de: "Tal", en: "Valley" } },
    ],
  });
  assert.deepEqual(problems(form()), []);
  assert.equal(landmarkInput(landmarkForm({ ...LANDMARK, date: null })).date, null);
});

test("a new one needs a place, a name and an image", () => {
  assert.deepEqual(problems(landmarkForm(null)), [
    "location required",
    "name.de required",
    "name.en required",
    "images required",
  ]);
});

test("each image needs its alt text in both languages, up to 60 images", () => {
  const images = [
    { image: "one", alt: both("Gipfel") },
    { image: "two", alt: { de: "Tal", en: " " } },
    { image: "three", alt: both("") },
  ];
  assert.deepEqual(problems(form({ images })), [
    "images.1.alt.en missing_en",
    "images.2.alt.de required",
    "images.2.alt.en required",
  ]);
  const many = Array.from({ length: 61 }, (_, index) => ({ image: `${index}`, alt: both("x") }));
  assert.deepEqual(problems(form({ images: many })), ["images images_too_many"]);
  assert.deepEqual(problems(form({ images: many.slice(1) })), []);
});

test("coordinates by hand make a place with the German name", () => {
  const typed = form({ place: byHand(" 52,52 ", "−13.405"), name: { de: " Hier ", en: "Here" } });
  assert.deepEqual(problems(typed), []);
  assert.deepEqual(landmarkInput(typed).location, {
    label: "Hier",
    street: null,
    postcode: null,
    city: null,
    countryCode: null,
    coordinates: { latitude: 52.52, longitude: -13.405 },
    providerId: null,
  });
  assert.deepEqual(problems(form({ place: byHand("", "181") })), [
    "location.coordinates.latitude required",
    "location.coordinates.longitude invalid_type",
  ]);
  // The hit from before does not count meanwhile.
  assert.deepEqual(problems(form({ place: { ...byHand("1", "2"), location: PLACE } })), []);
});

test("a place typed by hand opens with its coordinates, any other as chosen", () => {
  const { place } = landmarkForm({ ...LANDMARK, location: BY_HAND });
  assert.deepEqual(place, byHand("47.5", "11.25"));
  // Without a provider, but with an address nobody could type here.
  const other = { ...BY_HAND, city: "Beispielstadt" };
  assert.deepEqual(landmarkForm({ ...LANDMARK, location: other }).place.location, other);
});

test("degrees: a number within the limit", () => {
  assert.equal(degrees("90", 90), 90);
  assert.equal(degrees("-90.0", 90), -90);
  for (const text of ["", "90.1", "1.2.3", "52,52,1", "1e1", "0x1", "N 52", "."]) {
    assert.equal(degrees(text, 90), null, text);
  }
});

test("a hit names the landmark, unless someone typed a name", () => {
  const choose = (from: LandmarkForm, location: Location) =>
    withPlace(from, { location, byHand: false, latitude: "", longitude: "" });
  const first = choose(landmarkForm(null), PLACE);
  assert.deepEqual(first.name, both("Beispielberg"));
  const lake = { ...PLACE, label: "Beispielsee" };
  assert.deepEqual(choose(first, lake).name, both("Beispielsee"));
  const typed = { ...first, name: { de: "Beispielberg", en: "Example mountain" } };
  assert.deepEqual(choose(typed, lake).name, typed.name);
  assert.equal(
    choose(landmarkForm(null), { ...PLACE, label: "x".repeat(300) }).name.de.length,
    120,
  );
  // Going to the coordinates and back changes nothing.
  const away = withPlace(typed, { ...typed.place, byHand: true });
  assert.deepEqual(withPlace(away, { ...away.place, byHand: false }), typed);
});
