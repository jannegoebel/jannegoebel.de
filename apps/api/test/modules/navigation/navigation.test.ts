import t from "tap";
import { consumerHeaders } from "../../helpers/api-key.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { DASHBOARD_ORIGIN, signedIn } from "../../helpers/auth.ts";

type Test = Parameters<typeof buildTestApp>[0];
type Entry = { kind: "module" | "collection"; key: string; id?: string; visible: boolean };
const both = (de: string, en = de) => ({ de, en });

async function setUp(test: Test) {
  const app = await buildTestApp(test);
  await app.ready();
  const { cookie } = await signedIn(app);
  const call = (
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    url: string,
    payload?: unknown,
  ) =>
    app.inject({
      method,
      url: `/internal/v1${url}`,
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      ...(payload !== undefined && { payload: payload as object }),
    });
  const entries = async (): Promise<Entry[]> =>
    (await call("GET", "/navigation")).json().data.entries;
  const create = async (key: string, de: string, en: string) =>
    (
      await call("POST", "/collections", {
        type: "multiton",
        key,
        label: both(de, en),
        slug: both(key, key),
      })
    ).json().data;
  /** The entries as the dashboard sends them back. */
  const order = (list: Entry[]) =>
    list.map((entry) =>
      entry.kind === "module"
        ? { kind: "module", key: entry.key, visible: entry.visible }
        : { kind: "collection", id: entry.id, visible: entry.visible },
    );
  return { app, call, entries, create, order };
}

const keys = (list: Entry[]) =>
  list.map((entry) => `${entry.key}${entry.visible ? "" : " (hidden)"}`);

t.test(
  "module tabs come first in the code's order, new collections hidden at the end",
  async (t) => {
    const { entries, create } = await setUp(t);
    t.same(keys(await entries()), ["jannegram", "resume", "contact"], "neither Home nor Quiz");
    await create("projekte", "Projekte", "Projects");
    await create("ueber-mich", "Über mich", "About me");
    const list = await entries();
    t.same(keys(list), [
      "jannegram",
      "resume",
      "contact",
      "projekte (hidden)",
      "ueber-mich (hidden)",
    ]);
    t.match(list[1], {
      kind: "module",
      label: both("Lebenslauf", "Resume"),
      slug: both("lebenslauf", "resume"),
    });
    t.match(list[3], { kind: "collection", type: "multiton", label: both("Projekte", "Projects") });
  },
);

t.test("one list sets order and visibility of module tabs and collections", async (t) => {
  const { call, entries, create, order } = await setUp(t);
  const projects = await create("projekte", "Projekte", "Projects");
  const [jannegram, resume, contact, collection] = order(await entries());
  const saved = await call("PUT", "/navigation", {
    entries: [{ ...collection, visible: true }, resume, { ...jannegram, visible: false }, contact],
  });
  t.equal(saved.statusCode, 200);
  t.same(keys(saved.json().data.entries), ["projekte", "resume", "jannegram (hidden)", "contact"]);
  t.equal(
    (await call("GET", `/collections/${projects.id}`)).json().data.visible,
    true,
    "on the collection",
  );

  await call("PATCH", `/collections/${projects.id}`, { visible: false });
  t.same(keys(await entries())[0], "projekte (hidden)", "and back from there");
});

t.test("what is gone leaves, what is new joins, without a migration", async (t) => {
  const { app, call, entries, create, order } = await setUp(t);
  const projects = await create("projekte", "Projekte", "Projects");
  const current = order(await entries());
  await call("PUT", "/navigation", { entries: [current[3], current[2], current[1], current[0]] });

  // As if the code had a tab less before, and a module had left since.
  await app.mongo.database
    .collection("navigation")
    .updateOne({ _id: "main" as never }, { $pull: { entries: { key: "jannegram" } } as never });
  await app.mongo.database
    .collection("navigation")
    .updateOne(
      { _id: "main" as never },
      { $push: { entries: { kind: "module", key: "gone" } } as never },
    );
  t.same(keys(await entries()), ["projekte (hidden)", "contact", "resume", "jannegram"]);

  await call("DELETE", `/collections/${projects.id}`);
  t.same(keys(await entries()), ["contact", "resume", "jannegram"]);
});

t.test("a list that is out of date or names something unknown is refused", async (t) => {
  const { call, entries, create, order } = await setUp(t);
  const before = order(await entries());
  await create("projekte", "Projekte", "Projects");

  const outdated = await call("PUT", "/navigation", { entries: before });
  t.same([outdated.statusCode, outdated.json().message], [409, "navigation_outdated"]);

  const current = order(await entries());
  const doubled = await call("PUT", "/navigation", { entries: [...current, current[0]] });
  t.equal(doubled.json().message, "navigation_outdated");

  const unknown = await call("PUT", "/navigation", {
    entries: [...current.slice(1), { kind: "module", key: "home", visible: true }],
  });
  t.same(
    [unknown.statusCode, unknown.json().issues],
    [422, [{ path: "entries.3", code: "navigation_entry_unknown" }]],
  );
  const wrongKind = await call("PUT", "/navigation", {
    entries: [...current.slice(0, 3), { kind: "module", key: current[3]!.id, visible: false }],
  });
  t.equal(wrongKind.json().message, "navigation_entry_unknown");
});

t.test("the website gets the visible entries with their paths", async (t) => {
  const { app, call, entries, create, order } = await setUp(t);
  await create("projekte", "Projekte", "Projects");
  const [jannegram, resume, contact, projects] = order(await entries());
  await call("PUT", "/navigation", {
    entries: [jannegram, { ...projects, visible: true }, { ...resume, visible: false }, contact],
  });
  const response = await app.inject({
    url: "/public/v1/navigation",
    headers: await consumerHeaders(app),
  });
  t.same(response.json().data.entries, [
    {
      kind: "module",
      key: "jannegram",
      label: both("Jannegram"),
      path: { de: "/jannegram", en: "/en/jannegram" },
    },
    {
      kind: "collection",
      key: "projekte",
      label: both("Projekte", "Projects"),
      path: { de: "/projekte", en: "/en/projekte" },
    },
    {
      kind: "module",
      key: "contact",
      label: both("Kontakt", "Contact"),
      path: { de: "/kontakt", en: "/en/contact" },
    },
  ]);
});

t.test("a new order is in the audit log", async (t) => {
  const { app, call, entries, order } = await setUp(t);
  await call("PUT", "/navigation", { entries: order(await entries()).reverse() });
  const { events } = await app.audit.list({ limit: 5 });
  t.ok(events.some((event) => event.type === "navigation.updated"));
});
