import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";

type Answer = { status?: number; body?: string | object; headers?: Record<string, string> };

/** A Photon feature; without changes a sight with everything filled in. */
export function feature(
  properties: Record<string, unknown> = {},
  coordinates: unknown = [13.3777, 52.5163],
) {
  return {
    type: "Feature",
    properties: {
      osm_type: "W",
      osm_id: 518071791,
      type: "house",
      name: "Brandenburger Tor",
      street: "Pariser Platz",
      housenumber: "1",
      postcode: "10117",
      city: "Berlin",
      country: "Deutschland",
      countrycode: "DE",
      ...properties,
    },
    geometry: { type: "Point", coordinates },
  };
}

export const collection = (...features: unknown[]) => ({ type: "FeatureCollection", features });

/** A server that answers like Photon and records every search. */
export async function fakePhoton(test: { teardown: (fn: () => unknown) => void }) {
  const requests: { path: string; query: Record<string, string>; headers: IncomingHttpHeaders }[] =
    [];
  let answer: Answer | "silent" | "halfway" = { body: collection(feature()) };

  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url!, "http://photon");
    requests.push({
      path: pathname,
      query: Object.fromEntries(searchParams),
      headers: request.headers,
    });
    if (answer === "silent") return;
    if (answer === "halfway") return void response.write('{"features":');
    const { status = 200, body = "", headers = {} } = answer;
    response.writeHead(status, { "content-type": "application/json", ...headers });
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  test.teardown(() => {
    server.close();
    server.closeAllConnections();
  });

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    answerWith: (next: typeof answer) => {
      answer = next;
    },
  };
}
