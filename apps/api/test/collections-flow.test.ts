import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import t from "tap";
import { purgeSignature } from "../src/modules/website/purge.ts";
import { consumerHeaders } from "./helpers/api-key.ts";
import { DASHBOARD_ORIGIN, sessionCookie, signIn } from "./helpers/auth.ts";
import { eventually } from "./helpers/eventually.ts";
import { startStack } from "./helpers/stack.ts";
import { fakeObjectStore } from "./helpers/storage.ts";
import {
  postComplete,
  putImage,
  solid,
  STORAGE_ENVIRONMENT,
  storedUpload,
  TEST_PUBLIC_URL,
  waitForUpload,
} from "./helpers/uploads.ts";

const DAY = 24 * 60 * 60 * 1000;
const SECRET = "the-flow-purge-secret-that-is-long-enough";
const both = (de: string, en = de) => ({ de, en });

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/** The website's purge route: it records what the worker sends. */
async function fakeWebsite(test: { teardown: (fn: () => unknown) => void }) {
  const purges: IncomingHttpHeaders[] = [];
  const server = createServer((request, response) => {
    if (request.method === "POST" && request.url === "/purge") purges.push(request.headers);
    response.statusCode = 204;
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  test.teardown(() => new Promise((resolve) => server.close(resolve)));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, purges };
}

// A project from the dashboard to the website and out again, with API and worker as in
// production: a multiton with a property, a subpage with an image that is refused while
// incomplete, published, renamed, unpublished and deleted; a week later the image is gone.
t.test("a subpage from its collection to the website and out again", async (t) => {
  const storage = fakeObjectStore();
  const website = await fakeWebsite(t);
  const { api } = await startStack(t, {
    environment: { ...STORAGE_ENVIRONMENT, WEBSITE_URL: website.url, WEBSITE_PURGE_SECRET: SECRET },
    objectStore: storage.store,
  });
  const cookie = sessionCookie(await signIn(api));
  const dashboard = async (method: Method, url: string, payload?: object) =>
    api.inject({
      method,
      url: `/internal/v1${url}`,
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      ...(payload && { payload }),
    });
  const data = async (method: Method, url: string, payload?: object) => {
    const response = await dashboard(method, url, payload);
    t.equal(response.statusCode, 200, `${method} ${url}`);
    return response.json().data;
  };
  const consumer = await consumerHeaders(api);
  const resolve = async (path: string) =>
    (await api.inject({ url: "/public/v1/resolve", query: { path }, headers: consumer })).json()
      .data;
  const sitemap = async () =>
    (await api.inject({ url: "/public/v1/sitemap", headers: consumer }))
      .json()
      .data.entries.map(({ alternates }: { alternates: { de: string } }) => alternates.de);

  // The multiton, shown in the navigation, with a status on its cards.
  const projects = await data("POST", "/collections", {
    type: "multiton",
    label: both("Projekte", "Projects"),
    slug: both("projekte", "projects"),
  });
  await data("PATCH", `/collections/${projects.id}`, { visible: true });
  await data("PUT", `/collections/${projects.id}/properties`, {
    properties: [
      {
        id: "status",
        name: both("Status"),
        type: "select",
        translatable: true,
        options: [{ id: "live", label: both("aktiv", "live"), color: "green" }],
      },
    ],
  });
  await data("PUT", `/collections/${projects.id}/list-settings`, {
    listSettings: {
      sort: { by: "date", direction: "desc" },
      cardProperties: ["status"],
      cardImage: null,
      filter: null,
    },
  });
  t.match((await resolve("/projekte")).navigation.entries, [
    { kind: "module" },
    { kind: "module" },
    { kind: "module" },
    { kind: "collection", key: "projekte", path: both("/projekte", "/en/projects") },
  ]);

  // An image, rendered by the worker.
  const { id: image } = await putImage(
    api,
    cookie,
    storage,
    await solid(2000, 1000, "#2266aa").jpeg().toBuffer(),
  );
  await postComplete(api, cookie, image);
  t.match(await waitForUpload(api, cookie, image), { state: "ready" });

  // A subpage that uses it, refused while the English alt text is missing.
  const page = await data("POST", `/collections/${projects.id}/pages`, {
    title: both("Personal v2"),
  });
  t.same(page.draft.meta.slug, both("personal-v2"));
  const content = (alt: string) => ({
    meta: { ...page.draft.meta, teaser: both("Die Website.", "The website."), cover: image },
    blocks: [
      {
        id: "intro",
        type: "markdown",
        source: both(`![Startseite](upload:${image})`, `![${alt}](upload:${image})`),
      },
    ],
    properties: { status: "live" },
  });
  const draft = await data("PUT", `/pages/${page.id}/draft`, { revision: 0, content: content("") });
  t.match(draft.missing, [{ path: "blocks.0.source", language: "en", reason: "image_alt" }]);
  const refused = await dashboard("POST", `/pages/${page.id}/publish`, { revision: 1 });
  t.same(
    [refused.statusCode, refused.json().message, refused.json().issues],
    [422, "page_incomplete", [{ path: "blocks.0.source.en", code: "image_alt" }]],
  );
  t.match(await resolve("/projekte/personal-v2"), { kind: "not_found" }, "only a draft so far");

  await data("PUT", `/pages/${page.id}/draft`, { revision: 1, content: content("Home page") });
  const publication = await dashboard("POST", `/pages/${page.id}/publish`, { revision: 2 });
  t.equal(publication.json().message, "page_published");

  // The website shows it in both languages, in the overview and the sitemap.
  const overview = await resolve("/en/projects");
  t.match(overview.subpages, [
    {
      title: "Personal v2",
      teaser: "The website.",
      path: "/en/projects/personal-v2",
      properties: [{ name: "Status", display: { kind: "status", label: "live" } }],
    },
  ]);
  const subpage = await resolve("/projekte/personal-v2");
  t.match(subpage, {
    kind: "subpage",
    alternates: both("/projekte/personal-v2", "/en/projects/personal-v2"),
    page: { title: "Personal v2", seo: { description: "Die Website." } },
  });
  t.match(subpage.page.blocks[0].html, /<img[^>]+alt="Startseite"/);
  const publicKey = (url: string) => url.slice(TEST_PUBLIC_URL.length + 1);
  t.ok(storage.readPublic(publicKey(subpage.page.cover.url)), "the website can load the cover");
  t.ok(storage.readPublic(publicKey(subpage.page.seo.image.og)), "and its link preview");
  t.same(await sitemap(), ["/projekte", "/projekte/personal-v2"]);

  // A new slug: the old address leads straight to the new one.
  const published = await data("GET", `/pages/${page.id}`);
  const { revision } = await data("PUT", `/pages/${page.id}/draft`, {
    revision: published.revision,
    content: { ...published.draft, meta: { ...published.draft.meta, slug: both("website") } },
  });
  await data("POST", `/pages/${page.id}/publish`, { revision });
  t.same(await resolve("/projekte/personal-v2"), {
    kind: "redirect",
    location: "/projekte/website",
  });
  t.same(await resolve("/en/projects/personal-v2"), {
    kind: "redirect",
    location: "/en/projects/website",
  });
  // Newest first, and both languages are written within the same moment: compared by language.
  const previous: { language: string; slug: string }[] = (await data("GET", `/pages/${page.id}`))
    .previousSlugs;
  t.same(previous.map(({ language, slug }) => `${language}:${slug}`).toSorted(), [
    "de:personal-v2",
    "en:personal-v2",
  ]);
  t.same(
    (await data("GET", `/pages/${page.id}/versions`)).map(
      ({ number }: { number: number }) => number,
    ),
    [2, 1],
  );

  // Unpublished: gone from the website, old address included; draft and versions stay.
  await data("POST", `/pages/${page.id}/unpublish`);
  t.match(await resolve("/projekte/website"), { kind: "not_found" });
  t.match(await resolve("/projekte/personal-v2"), { kind: "not_found" });
  t.same((await resolve("/projekte")).subpages, []);
  t.same(await sitemap(), ["/projekte"]);
  t.equal((await storedUpload(api, image))?.usage, "attached", "draft and versions still use it");

  // Deleted: the image is released, kept for a week and then gone with its files.
  t.equal((await dashboard("DELETE", `/pages/${page.id}`)).json().message, "page_deleted");
  t.match(await storedUpload(api, image), { usage: "released", refs: [] });
  t.same(await api.uploads.cleanUp(new Date(Date.now() + 6 * DAY)), { deleted: 0 });
  t.same(await api.uploads.cleanUp(new Date(Date.now() + 8 * DAY)), { deleted: 1 });
  t.equal(await storedUpload(api, image), null);
  t.notOk(
    [...storage.objects.keys()].some((key) => key.includes(image)),
    "none of its files are left",
  );

  // Every change emptied the website's cache, signed; quick ones together.
  await eventually(() => website.purges.length > 0, 10_000);
  for (const headers of website.purges) {
    const timestamp = headers["x-purge-timestamp"] as string;
    t.equal(headers["x-purge-signature"], purgeSignature(SECRET, timestamp));
  }
});
