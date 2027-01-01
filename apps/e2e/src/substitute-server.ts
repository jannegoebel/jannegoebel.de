// Stands in for the services the API asks on the internet, so no test ever reaches them. Started
// by playwright.config.ts. Photon, the location search, knows only the places below.
import { createServer } from "node:http";
import { SUBSTITUTE_URL } from "./environment.ts";

/** Searches with this word in them fail, as if the service were down. */
const OUTAGE = "ausfall";

const place = (
  id: number,
  [longitude, latitude]: [number, number],
  properties: Record<string, string> & { name: string },
) => ({
  type: "Feature",
  properties: { osm_type: "N", osm_id: id, ...properties },
  geometry: { type: "Point", coordinates: [longitude, latitude] },
});

const PLACES = [
  place(1, [13.3777, 52.5163], {
    name: "Beispielturm",
    street: "Beispielstraße",
    housenumber: "1",
    postcode: "10117",
    city: "Berlin",
    countrycode: "DE",
  }),
  place(2, [9.4, 47.6], { name: "Beispielsee", countrycode: "CH" }),
  // The sea belongs to no country.
  place(3, [3.5, 56], { name: "Beispielmeer" }),
];

const { hostname, port } = new URL(SUBSTITUTE_URL);
createServer((request, response) => {
  const { pathname, searchParams } = new URL(request.url!, SUBSTITUTE_URL);
  const answer = (status: number, body: object) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (pathname === "/health") return answer(200, {});
  if (pathname !== "/photon/api") return answer(404, {});
  const search = searchParams.get("q")!.toLowerCase();
  if (search.includes(OUTAGE)) return answer(500, {});
  answer(200, {
    type: "FeatureCollection",
    features: PLACES.filter(({ properties }) => properties.name.toLowerCase().startsWith(search)),
  });
}).listen(Number(port), hostname);
