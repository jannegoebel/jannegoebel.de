import { dayOf, type PropertyDefinition } from "@jg/content";
import { ObjectId } from "mongodb";
import t from "tap";
import { createCollectionsRepository } from "../../../src/modules/collections/repository.ts";
import {
  createPagesRepository,
  createTemplatesRepository,
  createVersionsRepository,
} from "../../../src/modules/pages/repository.ts";
import type { PageContent } from "../../../src/modules/pages/schemas.ts";
import { createPagesService } from "../../../src/modules/pages/service.ts";
import { createSlugHistoryRepository } from "../../../src/modules/slug-history/repository.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { DASHBOARD_ORIGIN, signedIn } from "../../helpers/auth.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import { insertReady, STORAGE_ENVIRONMENT, storedUpload } from "../../helpers/uploads.ts";

type Test = Parameters<typeof buildTestApp>[0];
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
const both = (de: string, en = de) => ({ de, en });
const EMPTY = both("");

const STATUS: PropertyDefinition = {
  id: "status",
  name: both("Status"),
  type: "select",
  translatable: false,
  options: [{ id: "live", label: both("live"), color: "red" }],
};
const ROLE: PropertyDefinition = {
  id: "role",
  name: both("Rolle", "Role"),
  type: "text",
  translatable: true,
};

async function setUp(test: Test) {
  const storage = fakeObjectStore();
  const app = await buildTestApp(test, {
    environment: STORAGE_ENVIRONMENT,
    objectStore: storage.store,
  });
  await app.ready();
  const { cookie } = await signedIn(app);
  const call = (method: Method, url: string, payload?: unknown) =>
    app.inject({
      method,
      url: `/internal/v1${url}`,
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      ...(payload !== undefined && { payload: payload as object }),
    });
  const data = async (method: Method, url: string, payload?: unknown) =>
    (await call(method, url, payload)).json().data;
  const projects = await data("POST", "/collections", {
    type: "multiton",
    label: both("Projekte", "Projects"),
    slug: both("projekte", "projects"),
  });
  await call("PATCH", `/collections/${projects.id}`, { visible: true });
  await call("PUT", `/collections/${projects.id}/properties`, { properties: [STATUS, ROLE] });
  const subpage = (title = both("Personal v2"), template?: string) =>
    data("POST", `/collections/${projects.id}/pages`, { title, ...(template && { template }) });
  const image = async () => (await insertReady(app, storage)).id;
  /** Publishes the draft as it is now, or as it was at `revision`. */
  const publish = async (id: string, revision?: number) =>
    call("POST", `/pages/${id}/publish`, {
      revision: revision ?? (await data("GET", `/pages/${id}`)).revision,
    });
  /** Discards the draft, or makes a version the draft, as an editor with the latest one. */
  const revised = async (id: string, path: string) =>
    call("POST", `/pages/${id}/${path}`, {
      revision: (await data("GET", `/pages/${id}`)).revision,
    });
  return { app, call, data, projects, subpage, image, publish, revised };
}

/** A complete draft: everything both languages need. */
function complete(page: { draft: { meta: object } }, changes: object = {}) {
  return {
    meta: { ...page.draft.meta, teaser: both("Die Website.", "The website.") },
    blocks: [
      { id: "h", type: "heading", text: both("Stack"), level: 2 },
      { id: "p", type: "property", property: "status" },
    ],
    properties: { status: "live", role: both("Entwicklung", "Development") },
    ...changes,
  };
}

t.test("a new subpage starts as a draft at the end, with a free slug from its title", async (t) => {
  const { data, subpage, projects } = await setUp(t);
  const first = await subpage(both("Personal v2", "Personal v2"));
  t.match(first, {
    kind: "subpage",
    state: "draft",
    revision: 0,
    published: null,
    draft: {
      meta: { title: both("Personal v2"), slug: both("personal-v2") },
      blocks: [],
      properties: {},
    },
  });
  t.same(
    first.missing.map(
      (field: { path: string; language: string }) => `${field.path}.${field.language}`,
    ),
    [],
    "title and slug are there, nothing else is required",
  );
  const second = await subpage(both("Personal v2", "Über"));
  t.same(second.draft.meta.slug, both("personal-v2-2", "ueber"));
  const list = await data("GET", `/collections/${projects.id}/pages`);
  t.same(
    list.map((page: { id: string; order: number }) => [page.id, page.order]),
    [
      [first.id, 0],
      [second.id, 1],
    ],
  );
});

t.test("a draft is saved with its revision; a stale one is refused", async (t) => {
  const { call, subpage } = await setUp(t);
  const page = await subpage();
  const save = (revision: number, content: object) =>
    call("PUT", `/pages/${page.id}/draft`, { revision, content });
  const saved = await save(0, complete(page));
  t.equal(saved.statusCode, 200);
  t.match(saved.json().data, {
    revision: 1,
    state: "draft",
    draft: { properties: { status: "live" } },
  });

  const stale = await save(0, complete(page, { blocks: [] }));
  t.same([stale.statusCode, stale.json().message], [409, "page_conflict"]);
  t.equal(
    (await call("GET", `/pages/${page.id}`)).json().data.draft.blocks.length,
    2,
    "not overwritten",
  );
});

t.test(
  "publishing takes the draft its editor saw, not one saved in another tab since",
  async (t) => {
    const { call, data, subpage, publish } = await setUp(t);
    const page = await subpage();
    const save = (revision: number, content: object) =>
      data("PUT", `/pages/${page.id}/draft`, { revision, content });
    const older = await save(0, complete(page));
    const newer = await save(older.revision, complete(page, { blocks: [] }));

    const refused = await publish(page.id, older.revision);
    t.same([refused.statusCode, refused.json().message], [409, "page_conflict"]);
    t.equal((await data("GET", `/pages/${page.id}`)).published, null, "nothing was published");
    t.same(await data("GET", `/pages/${page.id}/versions`), []);

    t.equal((await publish(page.id, newer.revision)).json().message, "page_published");
    const again = await publish(page.id, newer.revision);
    t.equal(again.json().message, "page_conflict", "publishing is a change, too");
    t.equal((await call("POST", `/pages/${page.id}/publish`, {})).statusCode, 400);
  },
);

t.test(
  "a save that comes in between is not lost, whatever replaces the draft or publishes it",
  async (t) => {
    const { app, data, subpage } = await setUp(t);
    const page = await subpage();
    const database = app.mongo.database;
    const collections = createCollectionsRepository(database);
    let revision = 0;
    // Saves once more between the service's first look at the page and its own write.
    const between = async () => {
      revision = (
        await data("PUT", `/pages/${page.id}/draft`, { revision, content: complete(page) })
      ).revision;
    };
    const slow = createPagesService({
      client: app.mongo.client,
      pages: createPagesRepository(database),
      versions: createVersionsRepository(database),
      templates: createTemplatesRepository(database),
      slugHistory: createSlugHistoryRepository(database),
      uploads: app.uploads,
      collections: {
        ...collections,
        findById: async (id, session) => {
          // Only before the transaction, which looks the collection up again.
          if (!session) await between();
          return collections.findById(id, session);
        },
      },
    });
    const content = complete(page, { blocks: [] }) as unknown as PageContent;
    await t.rejects(slow.saveDraft(page.id, { revision, content }), { code: "page_conflict" });
    await t.rejects(slow.publish(page.id, revision), { code: "page_conflict" });
    t.match(await data("GET", `/pages/${page.id}`), {
      revision: 2,
      state: "draft",
      draft: { blocks: [{ id: "h" }, { id: "p" }] },
    });

    revision = (await data("POST", `/pages/${page.id}/publish`, { revision })).revision;
    const [version] = await data("GET", `/pages/${page.id}/versions`);
    const published = revision;
    await t.rejects(slow.discard(page.id, revision), { code: "page_conflict" });
    await t.rejects(slow.restore(page.id, version.id, revision), { code: "page_conflict" });
    t.equal((await data("GET", `/pages/${page.id}`)).revision, published + 2, "only the two saves");
  },
);

t.test("a property deleted while a draft is open: reload, then save and publish", async (t) => {
  const { call, data, subpage, publish, projects } = await setUp(t);
  const open = await subpage();
  const untouched = await subpage(both("Ohne Werte", "Without values"));
  const save = (page: { id: string }, revision: number, content: object) =>
    call("PUT", `/pages/${page.id}/draft`, { revision, content });
  const { revision } = (await save(open, 0, complete(open))).json().data;
  // Its block shows the status, but it has no value of its own.
  const content = { ...complete(untouched), properties: {} };
  const without = (await save(untouched, 0, content)).json().data;

  await call("PUT", `/collections/${projects.id}/properties`, { properties: [ROLE] });
  t.equal(
    (await save(open, revision, complete(open))).json().message,
    "page_conflict",
    "not validation_failed, which reloading would not explain",
  );
  t.equal((await publish(open.id, revision)).json().message, "page_conflict");

  const reloaded = await data("GET", `/pages/${open.id}`);
  t.same(reloaded.draft.properties, { role: both("Entwicklung", "Development") });
  t.match(reloaded.draft.blocks, [{ id: "h" }, { id: "p", property: "status" }], "still there");
  const saved = await save(open, reloaded.revision, reloaded.draft);
  t.equal(saved.json().message, "draft_saved", "its block may name what is gone");
  t.equal((await publish(open.id)).json().message, "page_published");

  const same = await data("GET", `/pages/${untouched.id}`);
  t.same([same.revision, same.updatedAt], [without.revision, without.updatedAt], "not changed");
  t.equal((await save(untouched, without.revision, content)).statusCode, 200);
});

t.test("a draft fits its kind and collection", async (t) => {
  const { call, data, subpage } = await setUp(t);
  const page = await subpage();
  const save = (content: object) =>
    call("PUT", `/pages/${page.id}/draft`, { revision: 0, content });

  const unknownValue = await save(complete(page, { properties: { gone: 1 } }));
  t.equal(unknownValue.json().message, "validation_failed");
  const badSlug = await save(
    complete(page, { meta: { ...page.draft.meta, slug: both("Personal V2") } }),
  );
  t.equal(badSlug.json().message, "validation_failed");

  const other = await subpage(both("Andere", "Other"));
  const taken = await call("PUT", `/pages/${other.id}/draft`, {
    revision: 0,
    content: complete(other, {
      meta: { ...other.draft.meta, slug: both("andere", "personal-v2") },
    }),
  });
  t.same(
    [taken.statusCode, taken.json().issues],
    [409, [{ path: "content.meta.slug.en", code: "slug_taken" }]],
  );

  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich"),
    slug: both("ich"),
  });
  const singleton = await data("GET", `/pages/${about.pageId}`);
  t.match(singleton, { kind: "singleton", draft: { meta: { title: both("Über mich") } } });
  const withProperty = await call("PUT", `/pages/${about.pageId}/draft`, {
    revision: 0,
    content: {
      meta: singleton.draft.meta,
      blocks: [{ id: "p", type: "property", property: "status" }],
      properties: {},
    },
  });
  t.equal(withProperty.json().message, "property_not_found", "no properties outside multitons");
});

t.test("publishing needs both languages and every required field", async (t) => {
  const { call, subpage, publish } = await setUp(t);
  const page = await subpage();
  await call("PUT", `/pages/${page.id}/draft`, {
    revision: 0,
    content: complete(page, {
      meta: { ...page.draft.meta, teaser: both("Nur Deutsch", "") },
      blocks: [{ id: "i", type: "image", image: null, alt: EMPTY, caption: EMPTY, width: "text" }],
      properties: { role: both("Entwicklung", "") },
    }),
  });
  const refused = await publish(page.id);
  t.equal(refused.statusCode, 422);
  t.same(refused.json().issues, [
    { path: "meta.teaser.en", code: "translation" },
    { path: "blocks.0.image", code: "required" },
    { path: "blocks.0.alt.de", code: "required" },
    { path: "blocks.0.alt.en", code: "required" },
    { path: "properties.role.en", code: "translation" },
  ]);
  const shown = (await call("GET", `/pages/${page.id}`)).json().data.missing;
  t.equal(shown.length, 5, "the dashboard sees the same before it tries");
});

t.test("publishing copies the draft, keeps a version and holds the images", async (t) => {
  const { app, call, data, subpage, image, publish } = await setUp(t);
  const page = await subpage();
  const cover = await image();
  await call("PUT", `/pages/${page.id}/draft`, {
    revision: 0,
    content: complete(page, { meta: { ...complete(page).meta, cover } }),
  });
  const published = await publish(page.id);
  t.equal(published.json().message, "page_published");
  const result = published.json().data;
  t.match(result, { state: "published", published: { meta: { cover } } });
  t.ok(result.firstPublishedAt);

  const again = await publish(page.id);
  t.equal(again.json().message, "page_unchanged", "nothing new, no new version");
  const versions = await data("GET", `/pages/${page.id}/versions`);
  t.same(
    versions.map((version: { number: number }) => version.number),
    [1],
  );
  t.same((await storedUpload(app, cover))?.refs.sort(), [
    `page-version:${versions[0].id}`,
    `page:${page.id}:draft`,
    `page:${page.id}:published`,
  ]);
  const summary = (await data("GET", `/collections/${page.collectionId}/pages`))[0];
  t.equal(
    summary.publishedAt,
    dayOf(new Date(result.firstPublishedAt)),
    "the day of the first publication",
  );
});

t.test("a changed draft, discarded, is the published state again", async (t) => {
  const { call, subpage, publish, revised } = await setUp(t);
  const page = await subpage();
  t.equal((await revised(page.id, "discard")).json().message, "page_not_published");
  await call("PUT", `/pages/${page.id}/draft`, { revision: 0, content: complete(page) });
  await publish(page.id);
  const current = (await call("GET", `/pages/${page.id}`)).json().data;
  const changed = await call("PUT", `/pages/${page.id}/draft`, {
    revision: current.revision,
    content: complete(page, { blocks: [] }),
  });
  t.equal(changed.json().data.state, "changed");
  const discarded = (await revised(page.id, "discard")).json().data;
  t.match(discarded, { state: "published", draft: { blocks: [{ id: "h" }, { id: "p" }] } });
});

t.test("discarding and restoring replace only the draft they were asked about", async (t) => {
  const { call, data, subpage, publish } = await setUp(t);
  const page = await subpage();
  await call("PUT", `/pages/${page.id}/draft`, { revision: 0, content: complete(page) });
  const { revision } = (await publish(page.id)).json().data;
  const [version] = await data("GET", `/pages/${page.id}/versions`);
  // Another tab saves meanwhile.
  await call("PUT", `/pages/${page.id}/draft`, {
    revision,
    content: complete(page, { blocks: [] }),
  });
  for (const path of ["discard", `versions/${version.id}/restore`]) {
    const refused = await call("POST", `/pages/${page.id}/${path}`, { revision });
    t.same([refused.statusCode, refused.json().message], [409, "page_conflict"], path);
  }
  const now = await data("GET", `/pages/${page.id}`);
  t.same([now.revision, now.draft.blocks], [revision + 1, []], "not replaced");
});

t.test("discarding leaves out values the collection no longer knows", async (t) => {
  const { call, subpage, publish, revised } = await setUp(t);
  const page = await subpage();
  const content = complete(page, { blocks: [] });
  await call("PUT", `/pages/${page.id}/draft`, { revision: 0, content });
  await publish(page.id);
  await call("PUT", `/collections/${page.collectionId}/properties`, {
    properties: [{ ...ROLE, translatable: false }],
  });
  const discarded = (await revised(page.id, "discard")).json().data;
  t.same(discarded.draft.properties, { role: "Entwicklung" });
  t.equal(discarded.state, "published", "the website shows the same");
  const saved = await call("PUT", `/pages/${page.id}/draft`, {
    revision: discarded.revision,
    content: discarded.draft,
  });
  t.equal(saved.statusCode, 200, "and it can be saved");
});

t.test("only the newest 20 versions stay, and their images with them", async (t) => {
  const { app, call, data, subpage, image, publish } = await setUp(t);
  const page = await subpage();
  const first = await image();
  let revision = 0;
  for (let number = 1; number <= 21; number++) {
    const blocks = [
      {
        id: "i",
        type: "image",
        image: number === 1 ? first : await image(),
        alt: both(`Bild ${number}`, `Image ${number}`),
        caption: EMPTY,
        width: "text",
      },
    ];
    const saved = await call("PUT", `/pages/${page.id}/draft`, {
      revision,
      content: complete(page, { blocks }),
    });
    revision = saved.json().data.revision;
    revision = (await publish(page.id)).json().data.revision;
  }
  const versions = await data("GET", `/pages/${page.id}/versions`);
  t.equal(versions.length, 20);
  t.same([versions[0].number, versions.at(-1).number], [21, 2]);
  t.same(versions[0].changes, ["blocks"]);
  t.equal(versions.at(-1).changes, null, "the one it could be compared with is gone");
  t.match(await storedUpload(app, first), { refs: [], usage: "released" }, "only version 1 had it");
});

t.test("each version says what it changed, and how many blocks it has", async (t) => {
  const { data, subpage, publish } = await setUp(t);
  const page = await subpage();
  let content = complete(page) as Record<string, any>;
  const next = async (changes: object) => {
    content = { ...content, ...changes };
    const { revision } = await data("GET", `/pages/${page.id}`);
    await data("PUT", `/pages/${page.id}/draft`, { revision, content });
    t.equal((await publish(page.id)).json().message, "page_published");
  };
  const column = { id: "c", type: "columns", columns: [[{ ...content.blocks[0], id: "i" }], []] };
  const meta = (changes: object) => ({ meta: { ...content.meta, ...changes } });

  await next({});
  await next(meta({ title: both("Neuer Titel", "New title") }));
  await next({ blocks: [...content.blocks, column] });
  await next({ properties: { status: "live" } });
  await next(meta({ seoTitle: both("SEO") }));
  await next(meta({ slug: both("neu", "new") }));
  await next({
    ...meta({ title: both("Alles"), teaser: both("Neu", "New") }),
    blocks: [],
    properties: {},
  });
  // Published again after it was taken off the website: a version without a change.
  await data("POST", `/pages/${page.id}/unpublish`);
  t.equal((await publish(page.id)).json().message, "page_published");

  const versions = await data("GET", `/pages/${page.id}/versions`);
  t.same(
    versions.map(({ number, blocks, changes }: Record<string, unknown>) => [
      number,
      blocks,
      changes,
    ]),
    [
      [8, 0, []],
      [7, 0, ["title", "blocks", "properties", "settings"]],
      [6, 3, ["settings"]],
      [5, 3, ["settings"]],
      [4, 3, ["properties"]],
      [3, 3, ["blocks"]],
      [2, 2, ["title"]],
      [1, 2, null],
    ],
  );
});

t.test("restoring keeps the address, even when another page has the old one", async (t) => {
  const { call, data, subpage, publish, revised } = await setUp(t);
  const page = await subpage();
  const save = async (id: string, content: object) => {
    const { revision } = await data("GET", `/pages/${id}`);
    return call("PUT", `/pages/${id}/draft`, { revision, content });
  };
  await save(page.id, complete(page));
  await publish(page.id);
  const moved = { ...page.draft.meta, title: both("Website"), slug: both("website") };
  await save(page.id, complete(page, { meta: moved }));
  await publish(page.id);
  const other = await subpage(both("Andere", "Other"));
  const taking = { ...other.draft.meta, slug: both("personal-v2") };
  t.equal((await save(other.id, complete(other, { meta: taking }))).statusCode, 200);
  t.equal((await publish(other.id)).json().message, "page_published");

  const first = (await data("GET", `/pages/${page.id}/versions`)).at(-1);
  const shown = await data("GET", `/pages/${page.id}/versions/${first.id}`);
  t.same(shown.content.meta.slug, both("personal-v2"), "the version itself stays as it was");
  const restored = (await revised(page.id, `versions/${first.id}/restore`)).json().data;
  t.match(restored.draft.meta, {
    title: both("Personal v2"),
    teaser: both("Die Website.", "The website."),
    slug: both("website"),
  });
  t.equal((await publish(page.id)).json().message, "page_published");
});

t.test("a singleton's version is restored as a whole", async (t) => {
  const { data, publish, revised } = await setUp(t);
  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich"),
    slug: both("ich"),
  });
  const { draft } = await data("GET", `/pages/${about.pageId}`);
  const title = both("Anders", "Different");
  await publish(about.pageId);
  const { revision } = await data("GET", `/pages/${about.pageId}`);
  await data("PUT", `/pages/${about.pageId}/draft`, {
    revision,
    content: { ...draft, meta: { ...draft.meta, title } },
  });
  await publish(about.pageId);
  const [, first] = await data("GET", `/pages/${about.pageId}/versions`);
  const restored = (await revised(about.pageId, `versions/${first.id}/restore`)).json().data;
  t.same(restored.draft, draft);
});

t.test("restoring a version makes it the draft and holds its images again", async (t) => {
  const { app, call, data, subpage, image, publish, revised } = await setUp(t);
  const page = await subpage();
  const old = await image();
  const blocks = (id: string) => [
    {
      id: "i",
      type: "image",
      image: id,
      alt: both("Bild", "Image"),
      caption: EMPTY,
      width: "text",
    },
  ];
  let revision = (
    await call("PUT", `/pages/${page.id}/draft`, {
      revision: 0,
      content: complete(page, { blocks: blocks(old) }),
    })
  ).json().data.revision;
  revision = (await publish(page.id)).json().data.revision;
  const next = await image();
  revision = (
    await call("PUT", `/pages/${page.id}/draft`, {
      revision,
      content: complete(page, { blocks: blocks(next) }),
    })
  ).json().data.revision;
  await publish(page.id);
  t.equal((await storedUpload(app, old))?.refs.length, 1, "only version 1 holds the old one");

  // The status option went meanwhile: the version's value does not come back with it.
  await call("PUT", `/collections/${page.collectionId}/properties`, { properties: [ROLE] });
  const [, firstVersion] = await data("GET", `/pages/${page.id}/versions`);
  const shown = await data("GET", `/pages/${page.id}/versions/${firstVersion.id}`);
  t.match(shown, { number: 1, content: { blocks: [{ image: old }] } });

  const restored = await revised(page.id, `versions/${firstVersion.id}/restore`);
  t.match(restored.json().data, {
    state: "changed",
    draft: { blocks: [{ image: old }], properties: { role: both("Entwicklung", "Development") } },
  });
  t.notOk("status" in restored.json().data.draft.properties);
  t.ok((await storedUpload(app, old))?.refs.includes(`page:${page.id}:draft`));
  t.equal(
    (await call("GET", `/pages/${page.id}/versions/${new ObjectId()}`)).json().message,
    "version_not_found",
  );
  t.equal((await revised(page.id, "versions/nonsense/restore")).statusCode, 404);
});

t.test(
  "a published slug that changes leaves its old address, while the website shows it",
  async (t) => {
    const { call, data, subpage, publish } = await setUp(t);
    const page = await subpage();
    let revision = (
      await call("PUT", `/pages/${page.id}/draft`, { revision: 0, content: complete(page) })
    ).json().data.revision;
    revision = (await publish(page.id)).json().data.revision;
    const renamed = complete(page, {
      meta: { ...complete(page).meta, slug: both("website", "personal-v2") },
    });
    revision = (await call("PUT", `/pages/${page.id}/draft`, { revision, content: renamed })).json()
      .data.revision;
    t.same(
      (await data("GET", `/pages/${page.id}`)).previousSlugs,
      [],
      "a draft's slug leaves nothing",
    );
    const published = (await publish(page.id)).json().data;
    t.same(
      published.previousSlugs.map(
        ({ language, slug }: { language: string; slug: string }) => `${language}:${slug}`,
      ),
      ["de:personal-v2"],
    );

    const removed = await call(
      "DELETE",
      `/pages/${page.id}/previous-slugs/${published.previousSlugs[0].id}`,
    );
    t.same(removed.json().data.previousSlugs, []);
    t.equal(
      (await call("DELETE", `/pages/${page.id}/previous-slugs/nonsense`)).json().message,
      "previous_slug_not_found",
    );
  },
);

t.test("unpublishing takes a subpage off the website; deleting releases everything", async (t) => {
  const { app, call, data, subpage, image, projects, publish } = await setUp(t);
  const page = await subpage();
  const cover = await image();
  await call("PUT", `/pages/${page.id}/draft`, {
    revision: 0,
    content: complete(page, { meta: { ...complete(page).meta, cover } }),
  });
  t.equal((await call("POST", `/pages/${page.id}/unpublish`)).json().message, "page_not_published");
  await publish(page.id);

  const unpublished = (await call("POST", `/pages/${page.id}/unpublish`)).json().data;
  t.match(unpublished, { state: "draft", published: null });
  t.equal((await data("GET", `/pages/${page.id}/versions`)).length, 1, "the version stays");
  t.notOk((await storedUpload(app, cover))?.refs.includes(`page:${page.id}:published`));

  t.equal((await call("DELETE", `/pages/${page.id}`)).statusCode, 200);
  t.match(await storedUpload(app, cover), { refs: [], usage: "released" });
  t.equal((await call("GET", `/pages/${page.id}`)).statusCode, 404);
  t.equal(await app.mongo.database.collection("page-versions").countDocuments(), 0);
  t.same(await data("GET", `/collections/${projects.id}/pages`), []);

  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich"),
    slug: both("ich"),
  });
  t.equal(
    (await call("POST", `/pages/${about.pageId}/unpublish`)).json().message,
    "page_is_singleton",
  );
  t.equal((await call("DELETE", `/pages/${about.pageId}`)).json().message, "page_is_singleton");
});

t.test("subpages are sorted by hand with the whole list", async (t) => {
  const { call, subpage, projects } = await setUp(t);
  const first = await subpage(both("Eins", "One"));
  const second = await subpage(both("Zwei", "Two"));
  const sorted = await call("PUT", `/collections/${projects.id}/pages/order`, {
    pages: [second.id, first.id],
  });
  t.same(
    sorted.json().data.map((page: { id: string }) => page.id),
    [second.id, first.id],
  );
  for (const pages of [
    [first.id],
    [first.id, first.id],
    [first.id, new ObjectId().toHexString()],
  ]) {
    t.equal(
      (await call("PUT", `/collections/${projects.id}/pages/order`, { pages })).json().message,
      "pages_outdated",
    );
  }
});

t.test("templates give new subpages their blocks, with ids of their own", async (t) => {
  const { app, call, data, subpage, image, projects } = await setUp(t);
  const logo = await image();
  const blocks = [
    { id: "h", type: "heading", text: both("Stack"), level: 2 },
    {
      id: "c",
      type: "columns",
      columns: [
        [{ id: "i", type: "image", image: logo, alt: EMPTY, caption: EMPTY, width: "text" }],
        [],
      ],
    },
    { id: "p", type: "property", property: "status" },
  ];
  const template = await data("POST", `/collections/${projects.id}/templates`, {
    name: "Projekt",
    blocks,
  });
  t.match(template, { name: "Projekt", blocks: [{ id: "h" }, { id: "c" }, { id: "p" }] });
  t.ok((await storedUpload(app, logo))?.refs.includes(`template:${template.id}`));

  const page = await subpage(both("Neu", "New"), template.id);
  t.equal(page.draft.blocks.length, 3);
  t.notSame(
    page.draft.blocks.map((block: { id: string }) => block.id),
    ["h", "c", "p"],
    "new ids",
  );
  t.not(page.draft.blocks[1].columns[0][0].id, "i", "inside columns too");
  t.ok((await storedUpload(app, logo))?.refs.includes(`page:${page.id}:draft`));

  const renamed = await data("PUT", `/templates/${template.id}`, {
    name: "Projekt kurz",
    blocks: blocks.slice(0, 1),
  });
  t.match(renamed, { name: "Projekt kurz", blocks: [{ id: "h" }] });
  t.notOk((await storedUpload(app, logo))?.refs.includes(`template:${template.id}`));
  t.equal((await data("GET", `/pages/${page.id}`)).draft.blocks.length, 3, "the subpage is apart");
  t.same(
    (await data("GET", `/collections/${projects.id}/templates`)).map(
      (each: { id: string }) => each.id,
    ),
    [template.id],
  );

  // The collection may lose a property that a template shows: it stays, and can be saved.
  const stale = { name: "X", blocks: [{ id: "p", type: "property", property: "gone" }] };
  const withGone = await call("POST", `/collections/${projects.id}/templates`, stale);
  t.equal(withGone.json().message, "template_created");
  const changed = await call("PUT", `/templates/${withGone.json().data.id}`, stale);
  t.equal(changed.json().message, "template_updated");
  t.equal((await call("DELETE", `/templates/${withGone.json().data.id}`)).statusCode, 200);
  const otherTemplate = await call("POST", `/collections/${projects.id}/pages`, {
    title: both("X"),
    template: new ObjectId().toHexString(),
  });
  t.equal(otherTemplate.json().message, "template_not_found");

  t.equal((await call("DELETE", `/templates/${template.id}`)).statusCode, 200);
  t.equal((await call("DELETE", `/templates/${template.id}`)).json().message, "template_not_found");
  t.equal((await call("PUT", `/templates/nonsense`, { name: "X", blocks: [] })).statusCode, 404);
});

t.test("templates and subpages belong to multitons", async (t) => {
  const { call, data } = await setUp(t);
  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich"),
    slug: both("ich"),
  });
  t.equal(
    (await call("GET", `/collections/${about.id}/templates`)).json().message,
    "collection_not_multiton",
  );
  t.equal(
    (await call("POST", `/collections/${about.id}/pages`, { title: both("X") })).json().message,
    "collection_not_multiton",
  );
  t.equal((await call("GET", `/collections/${new ObjectId()}/pages`)).statusCode, 404);
  t.equal((await call("GET", "/pages/nonsense")).statusCode, 404);
});

t.test("deleting a collection takes its pages, versions and templates", async (t) => {
  const { app, call, data, publish } = await setUp(t);
  const about = await data("POST", "/collections", {
    type: "singleton",
    label: both("Über mich"),
    slug: both("ich"),
  });
  const singleton = await data("GET", `/pages/${about.pageId}`);
  await call("PUT", `/pages/${about.pageId}/draft`, { revision: 0, content: singleton.draft });
  await publish(about.pageId);
  t.equal(await app.mongo.database.collection("page-versions").countDocuments(), 1);
  await call("DELETE", `/collections/${about.id}`);
  t.equal(await app.mongo.database.collection("page-versions").countDocuments(), 0);
  t.equal(
    await app.mongo.database
      .collection("pages")
      .countDocuments({ collectionId: new ObjectId(about.id) }),
    0,
  );
});

t.test("publishing, unpublishing, deleting and restoring are in the audit log", async (t) => {
  const { app, call, data, subpage, publish, revised } = await setUp(t);
  const page = await subpage();
  await call("PUT", `/pages/${page.id}/draft`, { revision: 0, content: complete(page) });
  await publish(page.id);
  const [version] = await data("GET", `/pages/${page.id}/versions`);
  await revised(page.id, `versions/${version.id}/restore`);
  await call("POST", `/pages/${page.id}/unpublish`);
  await call("DELETE", `/pages/${page.id}`);
  const { events } = await app.audit.list({ limit: 20 });
  const types = new Set(events.map((event) => event.type));
  for (const type of ["page.published", "page.restored", "page.unpublished", "page.deleted"]) {
    t.ok(types.has(type as never), type);
  }
});

t.test(
  "slugs stay free of the published ones, and a title without letters still gets one",
  async (t) => {
    const { call, subpage, publish } = await setUp(t);
    const first = await subpage(both("Personal v2"));
    await call("PUT", `/pages/${first.id}/draft`, { revision: 0, content: complete(first) });
    await publish(first.id);
    const second = await subpage(both("Personal v2"));
    t.same(second.draft.meta.slug, both("personal-v2-2"), "the published slug counts");
    const taken = await call("PUT", `/pages/${second.id}/draft`, {
      revision: 0,
      content: complete(second, {
        meta: { ...second.draft.meta, slug: both("personal-v2", "personal-v2-2") },
      }),
    });
    t.same(taken.json().issues, [{ path: "content.meta.slug.de", code: "slug_taken" }]);
    t.same((await subpage(both("🙂", "🙂"))).draft.meta.slug, both("seite"));
  },
);

t.test("unknown ids are not found", async (t) => {
  const { call, subpage, projects, revised } = await setUp(t);
  const page = await subpage();
  t.equal((await call("GET", "/collections/nonsense/pages")).statusCode, 404);
  t.equal(
    (
      await call("POST", `/collections/${projects.id}/pages`, {
        title: both("X"),
        template: "nonsense",
      })
    ).json().message,
    "template_not_found",
  );
  t.equal(
    (await revised(page.id, `versions/${new ObjectId()}/restore`)).json().message,
    "version_not_found",
  );
});

t.test("deleting an empty multiton takes its templates", async (t) => {
  const { app, call, data, image, projects } = await setUp(t);
  const logo = await image();
  const blocks = [
    { id: "i", type: "image", image: logo, alt: EMPTY, caption: EMPTY, width: "text" },
  ];
  await data("POST", `/collections/${projects.id}/templates`, { name: "Projekt", blocks });
  t.equal((await call("DELETE", `/collections/${projects.id}`)).statusCode, 200);
  t.equal(await app.mongo.database.collection("templates").countDocuments(), 0);
  t.match(await storedUpload(app, logo), { refs: [], usage: "released" });
});
