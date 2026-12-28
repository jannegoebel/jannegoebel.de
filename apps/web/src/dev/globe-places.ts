import type { JannegramPlace } from "../components/globe/PlacePopup.tsx";

/** Drawn, in another colour each and in both formats. */
const picture = (index: number): JannegramPlace["images"][number] => {
  const [width, height] = index % 2 === 0 ? [900, 1200] : [1200, 900];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="hsl(${index * 70} 40% 70%)"/><circle cx="50%" cy="40%" r="150" fill="#fff"/></svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return {
    image: { url, width: width!, height: height!, color: null, variants: [{ url, width: width! }] },
    alt: `Picture ${index + 1}`,
  };
};

const place = (
  id: string,
  name: string,
  latitude: number,
  longitude: number,
  { images = 1, day = null as string | null, tags = [] as string[] } = {},
): JannegramPlace => ({
  id,
  name,
  coordinates: { latitude, longitude },
  date: day === null ? null : { day, text: day.split("-").reverse().join(".") },
  tags,
  images: Array.from({ length: images }, (_, index) => picture(index)),
});

/** Sights everybody knows: close neighbours, both hemispheres and both sides of the date line. */
export const SAMPLE_PLACES: JannegramPlace[] = [
  place("berlin", "Berlin, Brandenburg Gate", 52.5163, 13.3777, {
    images: 3,
    day: "2026-05-17",
    tags: ["city", "gate"],
  }),
  place("potsdam", "Potsdam, Sanssouci", 52.4042, 13.0385),
  place("hamburg", "Hamburg, Elbphilharmonie", 53.5413, 9.9841),
  place("neuschwanstein", "Neuschwanstein Castle", 47.5576, 10.7498),
  place("paris", "Paris, Eiffel Tower", 48.8584, 2.2945),
  place("rome", "Rome, Colosseum", 41.8902, 12.4922, { images: 8, day: "2025-10-03" }),
  place("reykjavik", "Reykjavík, Hallgrímskirkja", 64.1417, -21.9267),
  place("giza", "Pyramids of Giza", 29.9792, 31.1342),
  place("cape-town", "Cape Town, Table Mountain", -33.9628, 18.4098),
  place("new-york", "New York, Statue of Liberty", 40.6892, -74.0445),
  place("san-francisco", "San Francisco, Golden Gate Bridge", 37.8199, -122.4783),
  place("rio", "Rio de Janeiro, Christ the Redeemer", -22.9519, -43.2105),
  place("tokyo", "Tokyo, Sensō-ji", 35.7148, 139.7967),
  place("sydney", "Sydney, Opera House", -33.8568, 151.2153),
  place("fiji", "Fiji, Taveuni", -16.8, -179.97),
];
