import type { Localized } from "@jg/content/plain";
import type { Landmark, LandmarkFieldsInput, Location } from "../api/internal/types.gen.ts";
import type { SaveProblem } from "../content/autosave.ts";
import { localizedProblems } from "./problems.ts";
import { type TagsForm, tagsProblems } from "./tags.ts";

export const MAX_NAME_LENGTH = 120;
export const MAX_IMAGES = 60;

/** A place as the field holds it: a hit of the search, or coordinates typed by hand. */
export type PlaceForm = {
  /** Kept while `byHand`, so going back to the search brings it back. */
  location: Location | null;
  byHand: boolean;
  latitude: string;
  longitude: string;
};

/** An image by the id of its upload. */
export type LandmarkImage = { image: string; alt: Localized<string> };

/** A landmark as the form holds it. */
export type LandmarkForm = TagsForm & {
  place: PlaceForm;
  name: Localized<string>;
  /** `2026-09-14`, or empty. */
  date: string;
  images: LandmarkImage[];
};

/** Entered by hand, a location is nothing but its coordinates and the landmark's name. */
const isByHand = ({ providerId, street, postcode, city, countryCode }: Location) =>
  !(providerId || street || postcode || city || countryCode);

function placeForm(location: Location | null): PlaceForm {
  if (!location || !isByHand(location)) {
    return { location, byHand: false, latitude: "", longitude: "" };
  }
  const { latitude, longitude } = location.coordinates;
  return {
    location: null,
    byHand: true,
    latitude: String(latitude),
    longitude: String(longitude),
  };
}

export function landmarkForm(landmark: Landmark | null): LandmarkForm {
  return {
    place: placeForm(landmark?.location ?? null),
    name: landmark?.name ?? { de: "", en: "" },
    date: landmark?.date ?? "",
    tags: landmark?.tags ?? [],
    tagText: "",
    images: landmark?.images.map(({ image, alt }) => ({ image: image.id, alt })) ?? [],
  };
}

/**
 * The form with another place. A hit gives its name to a landmark that has none yet, or only that
 * of the hit before; a name someone typed stays.
 */
export function withPlace(form: LandmarkForm, place: PlaceForm): LandmarkForm {
  const { location, byHand } = place;
  const before = form.place.location;
  if (!location || byHand || location === before) return { ...form, place };
  const nameOf = (hit: Location) => hit.label.slice(0, MAX_NAME_LENGTH).trim();
  const untouched = (text: string) =>
    text.trim() === "" || (before !== null && text === nameOf(before));
  if (!untouched(form.name.de) || !untouched(form.name.en)) return { ...form, place };
  return { ...form, place, name: { de: nameOf(location), en: nameOf(location) } };
}

/** Degrees as typed, with a point or a comma; null when it is none, or beyond `limit`. */
export function degrees(text: string, limit: number): number | null {
  const typed = text.trim().replace(",", ".").replace("−", "-");
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(typed)) return null;
  const value = Number(typed);
  return Math.abs(value) <= limit ? value : null;
}

const LIMITS = { latitude: 90, longitude: 180 } as const;

/** For a form without problems: by hand, the landmark's name is the place's as well. */
function locationInput({ place, name }: LandmarkForm): Location {
  if (!place.byHand) return place.location!;
  return {
    label: name.de.trim(),
    street: null,
    postcode: null,
    city: null,
    countryCode: null,
    coordinates: {
      latitude: degrees(place.latitude, LIMITS.latitude)!,
      longitude: degrees(place.longitude, LIMITS.longitude)!,
    },
    providerId: null,
  };
}

const trimmed = ({ de, en }: Localized<string>) => ({ de: de.trim(), en: en.trim() });

export function landmarkInput(form: LandmarkForm): LandmarkFieldsInput {
  return {
    name: trimmed(form.name),
    location: locationInput(form),
    date: form.date || null,
    tags: form.tags,
    images: form.images.map(({ image, alt }) => ({ image, alt: trimmed(alt) })),
  };
}

function placeProblems(place: PlaceForm): SaveProblem[] {
  if (!place.byHand) return place.location ? [] : [{ path: "location", code: "required" }];
  return (["latitude", "longitude"] as const).flatMap((axis) => {
    const path = `location.coordinates.${axis}`;
    if (!place[axis].trim()) return [{ path, code: "required" }];
    return degrees(place[axis], LIMITS[axis]) === null ? [{ path, code: "invalid_type" }] : [];
  });
}

/** What the API would refuse, by its paths and in the order of the form. */
export function landmarkProblems(form: LandmarkForm): SaveProblem[] {
  return [
    ...placeProblems(form.place),
    ...localizedProblems("name", form.name, true),
    ...tagsProblems(form),
    ...(form.images.length === 0 ? [{ path: "images", code: "required" }] : []),
    ...(form.images.length > MAX_IMAGES ? [{ path: "images", code: "images_too_many" }] : []),
    ...form.images.flatMap(({ alt }, index) => localizedProblems(`images.${index}.alt`, alt, true)),
  ];
}
