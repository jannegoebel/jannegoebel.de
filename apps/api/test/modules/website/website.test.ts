import { dayOf, type PropertyDefinition } from "@jg/content";
import t from "tap";
import { buildTestApp } from "../../helpers/app.ts";
import { consumerHeaders } from "../../helpers/api-key.ts";
import { DASHBOARD_ORIGIN, signedIn } from "../../helpers/auth.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import { insertReady, STORAGE_ENVIRONMENT, storedUpload } from "../../helpers/uploads.ts";

type Test = Parameters<typeof buildTestApp>[0];
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
type Page = { id: string; revision: number; draft: { meta: Record<string, unknown> } };
const both = (de: string, en = de) => ({ de, en });

const STATUS: PropertyDefinition = {
  id: "status",
  name: both("Status"),
  type: "select",
  translatable: false,
  options: [
    { id: "live", label: both("live"), color: "green" },
    { id: "paused", label: both("pausiert", "paused"), color: "neutral" },
    { id: "gone", label: both("eingestellt", "discontinued"), color: "red" },
  ],
};
const HOURS: PropertyDefinition = { id: "hours", name: both("Stunden", "Hours"), type: "number" };
const LOGO: PropertyDefinition = { id: "logo", name: both("Logo"), type: "image" };

async function setUp(test: Test) {
  const storage = fakeObjectStore();
  const app = await buildTestApp(test, {
    environment: STORAGE_ENVIRONMENT,
    objectStore: storage.store,
  });
  await app.ready();
  const { cookie } = await signedIn(app);
  const consumer = await consumerHeaders(app);
  const call = (method: Method, url: string, payload?: unknown) =>
    app.inject({
      method,
      url: `/internal/v1${url}`,
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      ...(payload !== undefined && { payload: payload as object }),
    });
  const data = async (method: Method, url: string, payload?: unknown) => {
    const response = await call(method, url, payload);
    if (response.statusCode !== 200) {
      throw new Error(`${method} ${url}: ${response.statusCode} ${response.body}`);
    }
    return response.json().data;
  };
  const resolveResponse = (path: string, options: { filter?: string; token?: string } = {}) =>
    app.inject({
      url: "/public/v1/resolve",
      query: { path, ...(options.filter && { filter: options.filter }) },
      headers: { ...consumer, ...(options.token && { "x-preview-token": options.token }) },
    });
  const resolve = async (path: string, options: { filter?: string; token?: string } = {}) =>
    (await resolveResponse(path, options)).json().data;
  const image = async () => (await insertReady(app, storage)).id;

  const projects = await data("POST", "/collections", {
    type: "multiton",
    label: both("Projekte", "Projects"),
    slug: both("projekte", "projects"),
  });
  await data("PATCH", `/collections/${projects.id}`, { visible: true });
  await data("PUT", `/collections/${projects.id}/properties`, {
    properties: [STATUS, HOURS, LOGO],
  });

  const publishPage = async (id: string) => {
    const { revision } = await data("GET", `/pages/${id}`);
    await data("POST", `/pages/${id}/publish`, { revision });
  };
  /** A subpage, saved with the content given and published unless told otherwise. */
  const subpage = async (
    title: string,
    { publish = true, ...changes }: { publish?: boolean } & Record<string, unknown> = {},
  ): Promise<Page> => {
    const page: Page = await data("POST", `/collections/${projects.id}/pages`, {
      title: both(title),
    });
    const { meta, ...rest } = changes as { meta?: object };
    const saved: Page = await data("PUT", `/pages/${page.id}/draft`, {
      revision: page.revision,
      content: { meta: { ...page.draft.meta, ...meta }, blocks: [], properties: {}, ...rest },
    });
    if (publish) await publishPage(page.id);
    return saved;
  };
  /** A new draft of a page, published unless told otherwise. */
  const change = async (
    id: string,
    update: (content: Record<string, any>) => void,
    publish = true,
  ) => {
    const page = await data("GET", `/pages/${id}`);
    update(page.draft);
    await data("PUT", `/pages/${id}/draft`, { revision: page.revision, content: page.draft });
    if (publish) await publishPage(id);
  };
  const token = async () => {
    const { url } = await data("POST", "/preview-tokens", {});
    return new URL(url).searchParams.get("token")!;
  };
  return {
    app,
    storage,
    call,
    publishPage,
    data,
    resolve,
    resolveResponse,
    image,
    projects,
    subpage,
    change,
    token,
    consumer,
  };
}

const titles = (list: { title: string }[]) => list.map(({ title }) => title);

t.test("an overview, a subpage and a singleton resolve in both languages", async (t) => {
  const { data, resolve, image, projects, subpage, publishPage } = await setUp(t);
  const cover = await image();
  const logo = await image();
  const og = await image();
  await data("PUT", `/collections/${projects.id}/list-settings`, {
    listSettings: {
      sort: { by: "date", direction: "desc" },
      cardProperties: ["status", "hours"],
      cardImage: "logo",
      filter: null,
    },
  });
  await data("PATCH", `/collections/${projects.id}`, {
    description: both(
      `Was ich baue ![Bild](upload:${cover})`,
      `What I build ![Image](upload:${cover})`,
    ),
  });
  const page = await subpage("Personal v2", {
    meta: {
      slug: both("personal-v2", "personal-v2-en"),
      teaser: both("Die Website.", "The website."),
      cover,
      ogImage: og,
      seoTitle: both("Persönliche Website", "Personal website"),
      publishedAt: "2026-03-01",
    },
    blocks: [
      { id: "h", type: "heading", text: both("Stack"), level: 2 },
      { id: "m", type: "markdown", source: both("## Stack\n\nText", "## Stack\n\nText") },
      { id: "p", type: "property", property: "status" },
    ],
    properties: { status: "live", hours: 120, logo },
  });

  const overview = await resolve("/en/projects");
  t.match(overview, {
    kind: "overview",
    language: "en",
    alternates: { de: "/projekte", en: "/en/projects" },
    preview: null,
    collection: { key: "projekte", label: "Projects", path: "/en/projects" },
    filter: null,
  });
  t.match(overview.collection.description, /^<p>What I build <img/);
  t.match(overview.navigation.entries, [{ kind: "module" }]);
  t.same(overview.subpages, [
    {
      id: page.id,
      title: "Personal v2",
      teaser: "The website.",
      path: "/en/projects/personal-v2-en",
      image: overview.subpages[0].image,
      cover: overview.subpages[0].cover,
      logo: overview.subpages[0].image,
      date: "2026-03-01",
      properties: [
        {
          id: "status",
          name: "Status",
          display: { kind: "status", label: "live", color: "green" },
        },
        { id: "hours", name: "Hours", display: { kind: "text", text: "120" } },
      ],
    },
  ]);
  t.match(
    overview.subpages[0].image,
    { width: 960, color: "#336699" },
    "the logo before the cover",
  );
  t.notOk("id" in overview.subpages[0].image, "images have no upload id");
  t.not(overview.subpages[0].cover, null, "a strip has the cover beside the logo");
  t.not(overview.subpages[0].cover.url, overview.subpages[0].logo.url);
  await data("PUT", `/collections/${projects.id}/list-settings`, {
    listSettings: {
      sort: { by: "date", direction: "desc" },
      cardProperties: ["status", "hours"],
      cardImage: null,
      filter: null,
    },
  });
  t.same((await resolve("/en/projects")).subpages, overview.subpages, "the first image property");

  const german = await resolve("/projekte/personal-v2/");
  t.match(german, {
    kind: "subpage",
    language: "de",
    alternates: { de: "/projekte/personal-v2", en: "/en/projects/personal-v2-en" },
    collection: { label: "Projekte", path: "/projekte" },
    page: {
      id: page.id,
      title: "Personal v2",
      teaser: "Die Website.",
      date: "2026-03-01",
      properties: [{ id: "status" }, { id: "hours", display: { text: "120" } }],
      seo: { title: "Persönliche Website", description: "Die Website." },
    },
  });
  t.match(german.page.cover, { url: /^https:\/\/s3\.example\.test\// });
  t.ok(german.page.logo);
  t.ok(german.page.seo.image);
  t.not(german.page.seo.image.url, german.page.cover.url, "the OG image before the cover");
  t.same(
    german.page.blocks.map((block: { type: string }) => block.type),
    ["heading", "markdown", "property"],
  );
  t.equal(german.page.blocks[0].anchor, "stack");
  t.match(german.page.blocks[1].html, /id="stack-2"/, "headings share their anchors");
  t.equal((await resolve("/en/projects/personal-v2-en")).page.seo.title, "Personal website");

  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich", "About"),
    slug: both("ueber-mich", "about"),
  });
  await data("PATCH", `/collections/${about.id}`, { visible: true });
  t.match(await resolve("/ueber-mich"), { kind: "not_found" }, "the singleton is not published");
  await publishPage(about.pageId);
  t.match(await resolve("/en/about"), {
    kind: "singleton",
    alternates: { de: "/ueber-mich", en: "/en/about" },
    collection: { key: "ueber-mich", label: "About" },
    page: { title: "About", date: null, teaser: null, cover: null, logo: null, properties: [] },
  });
});

t.test("paths that lead nowhere are not_found, with the navigation", async (t) => {
  const { data, resolve, resolveResponse, projects, subpage, publishPage } = await setUp(t);
  await subpage("Personal v2");
  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich", "About"),
    slug: both("ueber-mich", "about"),
  });
  await data("PATCH", `/collections/${about.id}`, { visible: true });
  await publishPage(about.pageId);
  for (const path of [
    "/",
    "/en",
    "/unbekannt",
    "/projects",
    "/en/projekte",
    "/projekte/unbekannt",
    "/projekte/personal-v2/mehr",
    "/ueber-mich/etwas",
    "/lebenslauf/mehr",
  ]) {
    const resolved = await resolve(path);
    t.match(resolved, { kind: "not_found", preview: null }, path);
    t.ok(resolved.navigation.entries.length > 0);
  }
  t.equal((await resolve("/en/unknown")).language, "en");
  for (const path of ["projekte", "//evil.test", "/projekte?x=1", ""]) {
    t.equal((await resolveResponse(path)).statusCode, 400, `${path} is no path`);
  }
  t.ok(projects);
});

t.test("old slugs redirect straight to where a page is now", async (t) => {
  const { data, resolve, projects, subpage, change, publishPage } = await setUp(t);
  const page = await subpage("Alt");
  await change(page.id, (content) => (content.meta.slug = both("mitte", "middle")));
  await change(page.id, (content) => (content.meta.slug = both("neu", "new")));
  t.same(await resolve("/projekte/alt"), { kind: "redirect", location: "/projekte/neu" });
  t.same(await resolve("/en/projects/middle"), { kind: "redirect", location: "/en/projects/new" });

  await data("PATCH", `/collections/${projects.id}`, { slug: both("arbeiten", "work") });
  await data("PATCH", `/collections/${projects.id}`, { slug: both("werke", "works") });
  t.same(await resolve("/projekte"), { kind: "redirect", location: "/werke" });
  t.same(await resolve("/en/work"), { kind: "redirect", location: "/en/works" });
  t.same(await resolve("/projekte/neu"), { kind: "redirect", location: "/werke/neu" });
  t.same(
    await resolve("/arbeiten/alt"),
    { kind: "redirect", location: "/werke/neu" },
    "an old collection slug and an old page slug in one step",
  );
  t.match(await resolve("/werke/neu"), { kind: "subpage" });
  t.match(await resolve("/projekte/unbekannt"), { kind: "not_found" });

  await data("POST", `/pages/${page.id}/unpublish`);
  t.match(await resolve("/werke/alt"), { kind: "not_found" }, "an unpublished target is gone");
  t.match(await resolve("/werke/neu"), { kind: "not_found" });

  await data("PATCH", `/collections/${projects.id}`, { visible: false });
  t.match(await resolve("/projekte"), { kind: "not_found" }, "a hidden target is gone");

  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich", "About"),
    slug: both("ueber-mich", "about"),
  });
  await data("PATCH", `/collections/${about.id}`, { visible: true });
  await publishPage(about.pageId);
  await data("PATCH", `/collections/${about.id}`, { slug: both("ich", "me") });
  t.same(await resolve("/ueber-mich"), { kind: "redirect", location: "/ich" });
  t.match(await resolve("/ueber-mich/etwas"), { kind: "not_found" });
});

t.test(
  "an unpublished subpage leaves overview and sitemap; its old slug leads nowhere",
  async (t) => {
    const { app, data, resolve, consumer, projects, subpage, change } = await setUp(t);
    const kept = await subpage("Bleibt");
    const gone = await subpage("Geht");
    await change(gone.id, (content) => (content.meta.slug = both("geht-neu")));
    await subpage("Entwurf", { publish: false });
    const sitemap = async () =>
      (await app.inject({ url: "/public/v1/sitemap", headers: consumer })).json().data.entries;

    t.same(titles((await resolve("/projekte")).subpages).toSorted(), ["Bleibt", "Geht"]);
    t.same(
      (await sitemap()).map(({ alternates }: { alternates: { de: string } }) => alternates.de),
      ["/projekte", "/projekte/bleibt", "/projekte/geht-neu"],
    );

    await data("POST", `/pages/${gone.id}/unpublish`);
    t.same(titles((await resolve("/projekte")).subpages), ["Bleibt"]);
    t.match(await resolve("/projekte/geht"), { kind: "not_found" });
    const entries = await sitemap();
    t.same(
      entries.map(({ alternates }: { alternates: object }) => alternates),
      [both("/projekte", "/en/projects"), both("/projekte/bleibt", "/en/projects/bleibt")],
    );
    const page = await data("GET", `/pages/${kept.id}`);
    t.equal(entries[1].lastModifiedAt, page.published.at);
    t.ok(
      entries[0].lastModifiedAt >= page.published.at,
      "the overview changed with its newest page",
    );

    await data("PATCH", `/collections/${projects.id}`, { visible: false });
    t.same(await sitemap(), [], "hidden collections are not in it");
  },
);

t.test("the sitemap lists published singletons", async (t) => {
  const { app, data, consumer, projects, publishPage } = await setUp(t);
  await data("PATCH", `/collections/${projects.id}`, { visible: false });
  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich", "About"),
    slug: both("ueber-mich", "about"),
  });
  await data("PATCH", `/collections/${about.id}`, { visible: true });
  const sitemap = async () =>
    (await app.inject({ url: "/public/v1/sitemap", headers: consumer })).json().data.entries;
  t.same(await sitemap(), []);
  await publishPage(about.pageId);
  t.match(await sitemap(), [{ alternates: both("/ueber-mich", "/en/about") }]);
});

t.test("overviews sort as their list settings say, missing values last", async (t) => {
  const { data, resolve, projects, subpage } = await setUp(t);
  const settings = (sort: object, filter: string | null = null) =>
    data("PUT", `/collections/${projects.id}/list-settings`, {
      listSettings: { sort, cardProperties: [], cardImage: null, filter },
    });
  await subpage("A", {
    meta: { publishedAt: "2026-01-01" },
    properties: { status: "gone", hours: 2020 },
  });
  await subpage("B", { meta: { publishedAt: "2026-03-01" }, properties: { status: "live" } });
  await subpage("C", { meta: { publishedAt: "2026-02-01" }, properties: { hours: 2024 } });
  await subpage("D", {
    meta: { publishedAt: "2026-02-01" },
    properties: { status: "live", hours: 2022 },
  });
  await subpage("E", { meta: { publishedAt: "2026-02-01" } });
  const order = async (filter?: string) =>
    titles((await resolve("/projekte", filter ? { filter } : {})).subpages);

  t.same(await order(), ["B", "C", "D", "E", "A"], "newest first, equal days by hand");
  await settings({ by: "date", direction: "asc" });
  t.same(await order(), ["A", "C", "D", "E", "B"]);
  await settings({ by: "manual" });
  t.same(await order(), ["A", "B", "C", "D", "E"]);
  const ids = (await data("GET", `/collections/${projects.id}/pages`)).map(
    (page: { id: string }) => page.id,
  );
  await data("PUT", `/collections/${projects.id}/pages/order`, { pages: ids.toReversed() });
  t.same(await order(), ["E", "D", "C", "B", "A"]);
  await settings({ by: "property", property: "status", direction: "asc" });
  t.same(
    await order(),
    ["B", "D", "A", "E", "C"],
    "options in their order; ties newest first, then by hand",
  );
  await settings({ by: "property", property: "status", direction: "desc" });
  t.same(await order(), ["A", "B", "D", "E", "C"], "missing values stay last");
  await settings({ by: "property", property: "hours", direction: "desc" });
  t.same(await order(), ["C", "D", "A", "B", "E"]);
  await settings({ by: "property", property: "hours", direction: "asc" });
  t.same(await order(), ["A", "D", "C", "B", "E"]);

  await settings({ by: "date", direction: "desc" }, "status");
  const all = await resolve("/en/projects");
  t.same(all.filter, {
    name: "Status",
    options: [
      { id: "live", label: "live", color: "green" },
      { id: "gone", label: "discontinued", color: "red" },
    ],
    active: null,
  });
  t.same(await order("live"), ["B", "D"]);
  const empty = await resolve("/projekte", { filter: "paused" });
  t.same([empty.subpages, empty.filter.active, empty.filter.options.length], [[], "paused", 2]);
  t.same(await order("unknown"), []);

  await settings({ by: "date", direction: "desc" });
  t.same(await order("live"), ["B", "E", "D", "C", "A"], "without a filter property it is ignored");

  // The published state keeps the value of an option deleted since; it counts as none.
  await data("PUT", `/collections/${projects.id}/properties`, {
    properties: [{ ...STATUS, options: STATUS.options.slice(0, 2) }, HOURS, LOGO],
  });
  await data("PUT", `/collections/${projects.id}/list-settings`, {
    listSettings: {
      sort: { by: "property", property: "status", direction: "asc" },
      cardProperties: ["status"],
      cardImage: null,
      filter: "status",
    },
  });
  const pruned = await resolve("/projekte");
  t.same(titles(pruned.subpages), ["B", "D", "E", "C", "A"]);
  t.same(pruned.subpages[4].properties, [], "a deleted option shows nothing");
  t.same(
    pruned.filter.options.map(({ id }: { id: string }) => id),
    ["live"],
  );
});

t.test("a published value follows its property when that changes", async (t) => {
  const { data, resolve, projects, subpage } = await setUp(t);
  const role = (translatable: boolean): PropertyDefinition => ({
    id: "role",
    name: both("Rolle", "Role"),
    type: "text",
    translatable,
  });
  const define = (...properties: PropertyDefinition[]) =>
    data("PUT", `/collections/${projects.id}/properties`, { properties });
  const shown = async () => (await resolve("/projekte")).subpages[0].properties;
  await define(role(false));
  await data("PUT", `/collections/${projects.id}/list-settings`, {
    listSettings: {
      sort: { by: "date", direction: "desc" },
      cardProperties: ["role"],
      cardImage: null,
      filter: null,
    },
  });
  await subpage("A", { properties: { role: "Entwicklung" } });
  await define(role(true));
  t.match(await shown(), [{ id: "role", display: { kind: "text", text: "Entwicklung" } }]);
  // Deleted and made again under the same name with another type: the old value fits no more.
  await define();
  await define({ id: "role", name: both("Rolle", "Role"), type: "date" });
  await data("PUT", `/collections/${projects.id}/list-settings`, {
    listSettings: {
      sort: { by: "property", property: "role", direction: "desc" },
      cardProperties: ["role"],
      cardImage: null,
      filter: null,
    },
  });
  t.same(await shown(), []);
});

t.test("draft mode shows drafts, hidden collections and new subpages", async (t) => {
  const { data, resolve, resolveResponse, projects, subpage, change, token } = await setUp(t);
  const page = await subpage("Veröffentlicht");
  await change(page.id, (content) => (content.meta.title = both("Geändert")), false);
  await subpage("Neu", { publish: false });
  await subpage("Ohne Slug", { publish: false, meta: { slug: both("", "no-slug") } });
  await data("PATCH", `/collections/${projects.id}`, { visible: false });
  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich", "About"),
    slug: both("ueber-mich", "about"),
  });

  t.match(await resolve("/projekte"), { kind: "not_found" });
  const preview = await token();
  const overview = await resolve("/projekte", { token: preview });
  t.match(overview, { kind: "overview", preview: { expiresAt: String } });
  t.ok(Date.parse(overview.preview.expiresAt) > Date.now() + 59 * 60 * 1000);
  t.same(titles(overview.subpages), ["Geändert", "Neu"], "today for the new one, then by hand");
  t.equal(overview.subpages[1].date, dayOf(new Date()), "the day in Berlin");
  t.same(titles((await resolve("/en/projects", { token: preview })).subpages).length, 3);
  t.match(await resolve("/projekte/veroeffentlicht", { token: preview }), {
    kind: "subpage",
    page: { title: "Geändert" },
  });
  t.match(await resolve("/projekte/neu", { token: preview }), { kind: "subpage" });
  t.match(await resolve("/ueber-mich", { token: preview }), {
    kind: "singleton",
    page: { title: "Über mich" },
  });
  t.match(await resolve("/unbekannt", { token: preview }), {
    kind: "not_found",
    preview: { expiresAt: String },
  });
  t.ok(about);

  for (const invalid of ["kurz", "a".repeat(43)]) {
    const response = await resolveResponse("/projekte", { token: invalid });
    t.same([response.statusCode, response.json().message], [401, "preview_token_invalid"]);
  }
});

t.test("a preview token links the website and expires with Redis", async (t) => {
  const { app, call, data, token } = await setUp(t);
  const link = await data("POST", "/preview-tokens", { path: "/en/projects/personal-v2" });
  const url = new URL(link.url);
  t.same(
    [url.origin, url.pathname, url.searchParams.get("path")],
    ["http://127.0.0.1:4310", "/preview", "/en/projects/personal-v2"],
  );
  t.match(url.searchParams.get("token"), /^[A-Za-z0-9_-]{43}$/);
  t.equal(new URL((await data("POST", "/preview-tokens", {})).url).searchParams.get("path"), "/");
  t.equal((await call("POST", "/preview-tokens", { path: "https://evil.test" })).statusCode, 400);

  // Only this test's: the development API may have tokens in the same Redis.
  const stored = () => app.redis.keys(`${app.redis.options.keyPrefix}preview-token:*`);
  const keys = await stored();
  t.equal(keys.length, 2, "only hashes are stored");
  t.notOk(keys.some((key) => key.includes(url.searchParams.get("token")!)));
  const ttl = await app.redis.ttl(keys[0]!.slice(keys[0]!.indexOf("preview-token:")));
  t.ok(ttl > 3590 && ttl <= 3600);

  const expiring = await token();
  t.match(await app.preview.verify(expiring), { expiresAt: Date });
  t.equal(await app.preview.verify(undefined), null);
  for (const key of await stored()) {
    await app.redis.del(key.slice(key.indexOf("preview-token:")));
  }
  await t.rejects(app.preview.verify(expiring), { code: "preview_token_invalid" });
});

t.test("a description's images are kept while it uses them", async (t) => {
  const { app, data, call, image, projects } = await setUp(t);
  const first = await image();
  const second = await image();
  const describe = (id: string) =>
    call("PATCH", `/collections/${projects.id}`, {
      description: both(`![Bild](upload:${id})`, `![Image](upload:${id})`),
    });
  const ref = `collection:${projects.id}`;
  t.equal((await describe(first)).statusCode, 200);
  t.match(await storedUpload(app, first), { refs: [ref], usage: "attached" });
  t.equal((await describe(second)).statusCode, 200);
  t.match(await storedUpload(app, first), { refs: [], usage: "released" });
  t.match(await storedUpload(app, second), { refs: [ref], usage: "attached" });
  const unknown = await describe("0123456789abcdef01234567");
  t.same([unknown.statusCode, unknown.json().message], [404, "upload_not_found"]);
  t.equal(
    (await data("PATCH", `/collections/${projects.id}`, { label: both("Werke") })).label.de,
    "Werke",
  );
  t.match(await storedUpload(app, second), { refs: [ref] }, "other changes keep them");

  await data("DELETE", `/collections/${projects.id}`);
  t.match(await storedUpload(app, second), { refs: [], usage: "released" });
});

t.test("a module tab answers while it is visible, and in draft mode", async (t) => {
  const { data, resolve, token } = await setUp(t);
  const setVisible = async (key: string, visible: boolean) => {
    const { entries } = await data("GET", "/navigation");
    await data("PUT", "/navigation", {
      entries: entries.map(
        (entry: { kind: string; key: string; id: string; visible: boolean }) => ({
          kind: entry.kind,
          ...(entry.kind === "module" ? { key: entry.key } : { id: entry.id }),
          visible: entry.key === key ? visible : entry.visible,
        }),
      ),
    });
  };
  const shown = await resolve("/lebenslauf");
  t.match(shown, {
    kind: "module",
    module: "resume",
    language: "de",
    alternates: { de: "/lebenslauf", en: "/en/resume" },
    preview: null,
  });
  const contact = await resolve("/en/contact/");
  t.match(contact, { kind: "module", module: "contact", language: "en" });
  t.notOk(
    contact.navigation.entries.some(({ key }: { key: string }) => key === "contact"),
    "in the footer, not in the navigation",
  );
  t.equal((await resolve("/resume")).kind, "not_found", "the English slug needs its prefix");

  await setVisible("resume", false);
  const hidden = await resolve("/en/resume");
  t.equal(hidden.kind, "not_found");
  t.notOk("alternates" in hidden, "so nothing links it as a translation");
  t.notOk(hidden.navigation.entries.some(({ key }: { key: string }) => key === "resume"));
  t.match(await resolve("/en/resume", { token: await token() }), {
    kind: "module",
    module: "resume",
    preview: { expiresAt: String },
  });
  await setVisible("resume", true);
  t.equal((await resolve("/lebenslauf")).kind, "module");
});

t.test("the quiz answers without being linked", async (t) => {
  const { resolve, token } = await setUp(t);
  const quiz = await resolve("/wer-hat-gefragt");
  t.match(quiz, { kind: "module", module: "quiz" });
  t.notOk(quiz.navigation.entries.some(({ key }: { key: string }) => key === "quiz"));
  t.equal((await resolve("/impressum")).kind, "not_found");
  t.equal((await resolve("/en/privacy", { token: await token() })).kind, "not_found");
});
