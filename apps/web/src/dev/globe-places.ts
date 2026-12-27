import type { Place } from "../lib/globe/groups.ts";

export interface SamplePlace extends Place {
  name: string;
}

const place = (id: string, name: string, latitude: number, longitude: number): SamplePlace => ({
  id,
  name,
  coordinates: { latitude, longitude },
});

/** Sights everybody knows: close neighbours, both hemispheres and both sides of the date line. */
export const SAMPLE_PLACES: SamplePlace[] = [
  place("berlin", "Berlin, Brandenburg Gate", 52.5163, 13.3777),
  place("potsdam", "Potsdam, Sanssouci", 52.4042, 13.0385),
  place("hamburg", "Hamburg, Elbphilharmonie", 53.5413, 9.9841),
  place("neuschwanstein", "Neuschwanstein Castle", 47.5576, 10.7498),
  place("paris", "Paris, Eiffel Tower", 48.8584, 2.2945),
  place("rome", "Rome, Colosseum", 41.8902, 12.4922),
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
