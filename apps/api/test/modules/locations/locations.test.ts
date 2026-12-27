import t from "tap";
import { loggerOptions } from "../../../src/logging/logger.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { DASHBOARD_ORIGIN, signedIn } from "../../helpers/auth.ts";
import { captureLogs } from "../../helpers/log-capture.ts";
import { collection, fakePhoton, feature } from "../../helpers/photon.ts";

async function setUp(test: Parameters<typeof buildTestApp>[0]) {
  const photon = await fakePhoton(test);
  const { lines, logger } = captureLogs(loggerOptions({ NODE_ENV: "test", LOG_LEVEL: "info" }));
  const app = await buildTestApp(test, { environment: { PHOTON_URL: photon.url }, logger });
  await app.ready();
  const { cookie } = await signedIn(app);
  const search = (text: string) =>
    app.inject({ url: "/internal/v1/locations", query: { search: text }, headers: { cookie } });
  return { app, photon, lines, cookie, search };
}

t.test("finds places in the User's language", async (t) => {
  const { app, photon, cookie, search } = await setUp(t);
  const setLanguage = (language: string) =>
    app.inject({
      method: "PATCH",
      url: "/internal/v1/me",
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      payload: { language },
    });
  for (const language of ["de", "en"]) {
    t.equal((await setLanguage(language)).statusCode, 200);
    const response = await search("Brandenburger Tor");
    t.equal(response.statusCode, 200);
    t.match(response.json().data, [{ label: "Brandenburger Tor", city: "Berlin" }]);
  }
  t.same(
    photon.requests.map(({ query }) => query.lang),
    ["de", "en"],
    "cached per language",
  );
});

t.test("the same search is answered from the cache for a day", async (t) => {
  const { app, photon, search } = await setUp(t);
  const first = await search("Brandenburger  Tor");
  for (const text of ["brandenburger tor", "  BRANDENBURGER Tor "]) {
    t.same((await search(text)).json(), first.json());
  }
  t.same(
    photon.requests.map(({ query }) => query.q),
    ["brandenburger tor"],
  );

  const prefix = app.redis.options.keyPrefix!;
  const [key] = await app.redis.keys(`${prefix}locations:*`);
  const seconds = await app.redis.ttl(key!.slice(prefix.length));
  t.ok(seconds > 86_340 && seconds <= 86_400, `${seconds} seconds`);

  photon.answerWith({ body: collection() });
  t.same((await search("nirgendwo")).json().data, []);
  t.same((await search("nirgendwo")).json().data, []);
  t.equal(photon.requests.length, 2, "nothing found is an answer, too");
});

t.test("neither the cache nor the logs show what was searched", async (t) => {
  const { app, photon, lines, search } = await setUp(t);
  await search("Geheimweg 5");
  photon.answerWith({ status: 503 });
  await search("Geheimweg 6");

  const keys = await app.redis.keys(`${app.redis.options.keyPrefix}*`);
  t.ok(keys.some((key) => key.includes("locations:")));
  t.notMatch(keys.join().toLowerCase(), "geheimweg");
  t.ok(lines.some((line) => JSON.stringify(line).includes("/locations")));
  t.notMatch(JSON.stringify(lines).toLowerCase(), "geheimweg");
});

t.test("an unavailable Photon is reported and not cached", async (t) => {
  const { photon, lines, search } = await setUp(t);
  photon.answerWith({ status: 503 });
  const response = await search("Brandenburger Tor");
  t.equal(response.statusCode, 503);
  t.match(response.json(), { ok: false, message: "location_search_unavailable" });
  t.ok(JSON.stringify(lines).includes("Photon answered 503"), "the log says why");

  photon.answerWith({ body: collection(feature()) });
  t.equal((await search("Brandenburger Tor")).statusCode, 200, "works again at once");
});

t.test("searches beyond the waiting line are unavailable, cached ones are not", async (t) => {
  const { photon, search } = await setUp(t);
  await search("cached");
  const responses = await Promise.all(["one", "two", "three", "four", "five"].map(search));
  const statuses = responses.map(({ statusCode }) => statusCode);
  t.ok(statuses.includes(200), "those that get their turn");
  t.ok(statuses.includes(503), "those that would wait too long");
  t.equal(photon.requests.length, 1 + statuses.filter((status) => status === 200).length);
  t.equal((await search("cached")).statusCode, 200);
});

t.test("limits how often may be searched", async (t) => {
  const { search } = await setUp(t);
  for (let count = 0; count < 30; count += 1) {
    t.equal((await search("Brandenburger Tor")).statusCode, 200);
  }
  const limited = await search("Brandenburger Tor");
  t.equal(limited.statusCode, 429);
  t.equal(limited.json().message, "rate_limited");
  t.ok(Number(limited.headers["retry-after"]) > 0);
});

t.test("needs 3 to 100 characters and a session", async (t) => {
  const { app, photon, search } = await setUp(t);
  for (const text of ["", "ab", "  a  ", "x".repeat(101)]) {
    const response = await search(text);
    t.equal(response.statusCode, 400, JSON.stringify(text.slice(0, 5)));
    t.match(response.json().issues, [{ path: "search" }]);
  }
  t.equal((await app.inject("/internal/v1/locations?search=Berlin")).statusCode, 401);
  t.equal(photon.requests.length, 0);
});
