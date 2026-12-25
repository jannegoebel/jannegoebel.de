import type { PropertyDefinition } from "@jg/content";
import { ObjectId } from "mongodb";
import t from "tap";
import type { Application } from "../../../src/app.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { DASHBOARD_ORIGIN, signedIn } from "../../helpers/auth.ts";

type Test = Parameters<typeof buildTestApp>[0];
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
  const create = async (body: object) => {
    const response = await call("POST", "/collections", body);
    return response.json().data;
  };
  const projects = () =>
    create({
      type: "multiton",
      label: both("Projekte", "Projects"),
      slug: both("projekte", "projects"),
    });
  return { app, call, create, projects };
}

/** A subpage as A4 will store it, written straight into the page store. */
async function addSubpage(
  app: Application,
  collectionId: string,
  properties: Record<string, unknown>,
) {
  const empty = both("");
  const content = {
    meta: {
      title: both("Personal v2"),
      slug: both("personal-v2"),
      teaser: empty,
      seoTitle: empty,
      seoDescription: empty,
      cover: null,
      ogImage: null,
      publishedAt: null,
    },
    blocks: [],
    properties,
  };
  await app.mongo.database.collection("pages").insertOne({
    _id: new ObjectId(),
    collectionId: new ObjectId(collectionId),
    kind: "subpage",
    draft: content,
    published: { ...content, at: new Date() },
    revision: 1,
    order: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

const STATUS: PropertyDefinition = {
  id: "status",
  name: both("Status"),
  type: "select",
  translatable: false,
  options: [
    { id: "live", label: both("live"), color: "red" },
    { id: "planning", label: both("planning"), color: "green-soft" },
  ],
};
const LOGO: PropertyDefinition = { id: "logo", name: both("Logo"), type: "image" };
const ROLE: PropertyDefinition = {
  id: "role",
  name: both("Rolle", "Role"),
  type: "text",
  translatable: true,
};

t.test(
  "a multiton starts hidden, with its key from the label and settings for its list",
  async (t) => {
    const { call, projects } = await setUp(t);
    const created = await projects();
    t.match(created, {
      key: "projekte",
      type: "multiton",
      visible: false,
      description: both(""),
      properties: [],
      listSettings: {
        sort: { by: "date", direction: "desc" },
        cardProperties: [],
        cardImage: null,
        filter: null,
      },
      pageId: null,
      subpageCount: 0,
      previousSlugs: [],
    });
    const list = await call("GET", "/collections");
    t.same(
      list.json().data.map((each: { id: string }) => each.id),
      [created.id],
    );
    t.same((await call("GET", `/collections/${created.id}`)).json().data, created);
  },
);

t.test("a singleton gets its page, titled like the collection", async (t) => {
  const { app, create } = await setUp(t);
  const about = await create({
    type: "singleton",
    label: both("Über mich", "About me"),
    slug: both("ueber-mich", "about-me"),
  });
  t.match(about, { key: "ueber-mich", description: null, listSettings: null, subpageCount: 0 });
  const page = await app.mongo.database
    .collection("pages")
    .findOne({ _id: new ObjectId(about.pageId) });
  t.match(page, {
    kind: "singleton",
    published: null,
    draft: { meta: { title: both("Über mich", "About me") } },
  });
});

t.test("keys and slugs are unique; module tabs and the website keep theirs", async (t) => {
  const { create, call, projects } = await setUp(t);
  await projects();
  const attempt = (body: object) => call("POST", "/collections", { type: "multiton", ...body });

  const sameKey = await attempt({ label: both("Projekte"), slug: both("work", "work") });
  t.same([sameKey.statusCode, sameKey.json().message], [409, "collection_key_taken"]);

  const sameSlug = await attempt({
    label: both("Arbeit"),
    slug: both("arbeit", "projects"),
    key: "arbeit",
  });
  t.same(
    [sameSlug.statusCode, sameSlug.json().issues],
    [409, [{ path: "slug.en", code: "slug_taken" }]],
  );

  const module = await attempt({ label: both("CV"), slug: both("lebenslauf", "cv") });
  t.same(module.json().issues, [{ path: "slug.de", code: "slug_taken" }], "a module tab's");
  const reserved = await attempt({ label: both("Englisch"), slug: both("en", "english") });
  t.same(reserved.json().issues, [{ path: "slug.de", code: "slug_taken" }], "the website's");
  t.ok(
    await create({ type: "multiton", label: both("CV"), slug: both("cv", "lebenslauf") }),
    "per language",
  );

  const noKey = await attempt({ label: both("2026"), slug: both("jahr", "year") });
  t.same(noKey.json().issues, [{ path: "key", code: "key_invalid" }]);
  const invalid = await attempt({ label: both("x", ""), slug: both("Projekte", "x") });
  t.equal(invalid.json().message, "validation_failed", "both labels and valid slugs");
});

t.test("key and type cannot change", async (t) => {
  const { call, projects } = await setUp(t);
  const { id } = await projects();
  for (const body of [{ type: "singleton" }, { key: "other" }]) {
    const response = await call("PATCH", `/collections/${id}`, body);
    t.same(
      [response.statusCode, response.json().message],
      [400, "validation_failed"],
      Object.keys(body)[0]!,
    );
  }
});

t.test("general settings: label, visibility and a description in both languages", async (t) => {
  const { call, create, projects } = await setUp(t);
  const { id } = await projects();
  const changed = await call("PATCH", `/collections/${id}`, {
    label: both("Arbeiten", "Work"),
    visible: true,
    description: both("Woran ich arbeite.", "What I work on."),
  });
  t.match(changed.json().data, {
    label: both("Arbeiten", "Work"),
    visible: true,
    slug: both("projekte", "projects"),
  });

  const other = await create({ type: "multiton", label: both("Andere"), slug: both("andere") });
  const taken = await call("PATCH", `/collections/${other.id}`, {
    slug: both("projekte", "others"),
  });
  t.same([taken.statusCode, taken.json().issues], [409, [{ path: "slug.de", code: "slug_taken" }]]);

  const half = await call("PATCH", `/collections/${id}`, { description: both("Nur Deutsch", "") });
  t.same(
    [half.statusCode, half.json().issues],
    [422, [{ path: "description.en", code: "translation_missing" }]],
  );

  const about = await create({
    type: "singleton",
    label: both("Über mich"),
    slug: both("ueber-mich"),
  });
  const singleton = await call("PATCH", `/collections/${about.id}`, { description: both("x") });
  t.equal(singleton.json().message, "collection_not_multiton");
  t.equal(
    (await call("PATCH", `/collections/${new ObjectId()}`, { visible: true })).statusCode,
    404,
  );
  t.equal((await call("PATCH", "/collections/nonsense", { visible: true })).statusCode, 404);
});

t.test(
  "a new slug of a shown collection keeps the old one; a hidden one leaves nothing",
  async (t) => {
    const { app, call, create, projects } = await setUp(t);
    const { id } = await projects();
    await call("PATCH", `/collections/${id}`, { slug: both("arbeiten", "projects") });
    t.same(
      (await call("GET", `/collections/${id}`)).json().data.previousSlugs,
      [],
      "hidden: never reachable",
    );

    await call("PATCH", `/collections/${id}`, { visible: true });
    const renamed = (
      await call("PATCH", `/collections/${id}`, { slug: both("werke", "work") })
    ).json().data;
    t.same(
      renamed.previousSlugs
        .map(({ language, slug }: { language: string; slug: string }) => `${language}:${slug}`)
        .sort(),
      ["de:arbeiten", "en:projects"],
      "one per changed language",
    );

    const back = (
      await call("PATCH", `/collections/${id}`, { slug: both("arbeiten", "work") })
    ).json().data;
    t.same(
      back.previousSlugs.map(({ slug }: { slug: string }) => slug).sort(),
      ["projects", "werke"],
      "taking an old slug back removes its entry",
    );

    const other = await create({
      type: "multiton",
      label: both("Andere", "Others"),
      slug: both("werke", "others"),
    });
    t.ok(other.id);
    const after = (await call("GET", `/collections/${id}`)).json().data;
    t.same(
      after.previousSlugs.map(({ slug }: { slug: string }) => slug),
      ["projects"],
      "the new owner wins",
    );

    const entry = after.previousSlugs[0].id;
    const removed = await call("DELETE", `/collections/${id}/previous-slugs/${entry}`);
    t.same(removed.json().data.previousSlugs, []);
    t.equal(
      (await call("DELETE", `/collections/${id}/previous-slugs/${entry}`)).json().message,
      "previous_slug_not_found",
    );
    t.equal((await call("DELETE", `/collections/${id}/previous-slugs/nonsense`)).statusCode, 404);
    t.equal(await app.mongo.database.collection("slug-history").countDocuments(), 0);
  },
);

t.test("a singleton's old slug only counts once its page is published", async (t) => {
  const { app, call, create } = await setUp(t);
  const about = await create({
    type: "singleton",
    label: both("Über mich"),
    slug: both("ueber-mich", "about"),
  });
  await call("PATCH", `/collections/${about.id}`, { visible: true });
  await call("PATCH", `/collections/${about.id}`, { slug: both("ich", "about") });
  t.same((await call("GET", `/collections/${about.id}`)).json().data.previousSlugs, []);

  await app.mongo.database
    .collection("pages")
    .updateOne({ _id: new ObjectId(about.pageId) }, { $set: { published: { at: new Date() } } });
  const renamed = (
    await call("PATCH", `/collections/${about.id}`, { slug: both("janne", "about") })
  ).json().data;
  t.same(
    renamed.previousSlugs.map(({ slug }: { slug: string }) => slug),
    ["ich"],
  );
});

t.test(
  "properties: types stay, both languages needed, deleted values leave the drafts",
  async (t) => {
    const { app, call, projects } = await setUp(t);
    const { id } = await projects();
    const put = (properties: PropertyDefinition[]) =>
      call("PUT", `/collections/${id}/properties`, { properties });

    const set = await put([STATUS, ROLE, LOGO]);
    t.same(set.json().data.properties, [STATUS, ROLE, LOGO]);
    await addSubpage(app, id, {
      status: "live",
      role: both("Entwicklung", "Development"),
      logo: "6762f1a2b3c4d5e6f7a8b9c0",
    });

    const retyped = await put([{ ...ROLE, type: "url" } as PropertyDefinition]);
    t.same(
      [retyped.statusCode, retyped.json().issues],
      [409, [{ path: "properties.0.type", code: "property_type_changed" }]],
    );

    const half = await put([{ ...ROLE, name: both("Rolle", "") }]);
    t.same(
      [half.statusCode, half.json().issues],
      [422, [{ path: "properties.0.name.en", code: "translation_missing" }]],
    );

    const withoutLive = {
      ...STATUS,
      options: STATUS.options.filter((option) => option.id !== "live"),
    };
    await put([withoutLive, { ...ROLE, translatable: false }]);
    const page = await app.mongo.database.collection("pages").findOne({ kind: "subpage" });
    t.same(
      page?.draft.properties,
      { role: "Entwicklung" },
      "the option and the image property are gone",
    );
    t.same(page?.published.properties.status, "live", "the published state keeps its values");

    const singleton = await call("POST", "/collections", {
      type: "singleton",
      label: both("Ich"),
      slug: both("ich"),
    });
    const refused = await call("PUT", `/collections/${singleton.json().data.id}/properties`, {
      properties: [],
    });
    t.equal(refused.json().message, "collection_not_multiton");
  },
);

t.test("list settings fit the properties, and forget deleted ones", async (t) => {
  const { call, projects } = await setUp(t);
  const { id } = await projects();
  await call("PUT", `/collections/${id}/properties`, { properties: [STATUS, ROLE, LOGO] });
  const settings = {
    sort: { by: "property", property: "status", direction: "asc" },
    cardProperties: ["status", "role"],
    cardImage: "logo",
    filter: "status",
  };
  const put = (listSettings: object) =>
    call("PUT", `/collections/${id}/list-settings`, { listSettings });
  t.same((await put(settings)).json().data.listSettings, settings);

  const wrong = await put({ ...settings, cardImage: "status", filter: "gone" });
  t.same(
    [wrong.statusCode, wrong.json().issues],
    [
      422,
      [
        { path: "cardImage", code: "wrong_type" },
        { path: "filter", code: "unknown_property" },
      ],
    ],
  );

  const pruned = await call("PUT", `/collections/${id}/properties`, { properties: [ROLE] });
  t.same(pruned.json().data.listSettings, {
    sort: { by: "date", direction: "desc" },
    cardProperties: ["role"],
    cardImage: null,
    filter: null,
  });
});

t.test("a multiton is deleted only without subpages; a singleton with its page", async (t) => {
  const { app, call, create, projects } = await setUp(t);
  const { id } = await projects();
  await addSubpage(app, id, {});
  const full = await call("DELETE", `/collections/${id}`);
  t.same([full.statusCode, full.json().message], [409, "collection_not_empty"]);
  t.equal((await call("GET", `/collections/${id}`)).json().data.subpageCount, 1);
  t.equal((await call("GET", "/collections")).json().data[0].subpageCount, 1, "in the list too");

  const about = await create({
    type: "singleton",
    label: both("Über mich"),
    slug: both("ueber-mich"),
  });
  t.equal((await call("DELETE", `/collections/${about.id}`)).statusCode, 200);
  t.equal(await app.mongo.database.collection("pages").countDocuments({ kind: "singleton" }), 0);
  t.equal((await call("GET", `/collections/${about.id}`)).statusCode, 404);
  t.equal((await call("DELETE", `/collections/${about.id}`)).statusCode, 404);

  await app.mongo.database.collection("pages").deleteMany({});
  t.equal((await call("DELETE", `/collections/${id}`)).statusCode, 200, "empty now");
});

t.test("every change is in the audit log", async (t) => {
  const { app, call, projects } = await setUp(t);
  const { id } = await projects();
  await call("PATCH", `/collections/${id}`, { visible: true });
  await call("DELETE", `/collections/${id}`);
  const { events } = await app.audit.list({ limit: 10 });
  const types = events.map((event) => event.type);
  for (const type of ["collection.created", "collection.updated", "collection.deleted"]) {
    t.ok(types.includes(type as never), type);
  }
});

t.test("other failures of the database are passed on, not taken for a clash", async (t) => {
  const { MongoServerError } = await import("mongodb");
  const { createCollectionsService } = await import("../../../src/modules/collections/service.ts");
  for (const failure of [
    new Error("down"),
    new MongoServerError({ code: 112, message: "WriteConflict" }),
  ]) {
    const service = createCollectionsService({
      client: {
        startSession: () => ({
          withTransaction: async () => {
            throw failure;
          },
          endSession: async () => {},
        }),
      },
    } as never);
    await t.rejects(
      service.create({ type: "multiton", label: both("Projekte"), slug: both("projekte") }),
      failure,
    );
  }
});
