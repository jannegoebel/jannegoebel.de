import t from "tap";
import { moduleApp } from "../../helpers/module.ts";
import { insertReady } from "../../helpers/uploads.ts";

const ENTRY = {
  kind: "profession",
  organization: { name: "Beispiel GmbH", url: "https://example.com" },
  logo: null as string | null,
  title: { de: "Entwicklung", en: "Development" } as { de: string; en: string } | null,
  tags: ["typescript", "react"],
  start: "2023-01",
  end: null as string | null,
};

t.test("an entry is saved, shown at once, replaced and deleted", async (t) => {
  const { data, answer, published, upload, usageOf, purges, audited } = await moduleApp(t);
  const logo = await upload("logo");
  const created = await data("POST", "/resume", { ...ENTRY, logo });
  t.match(created, { ...ENTRY, logo: { id: logo, width: 960 } });
  t.equal(await usageOf(logo), "attached");

  const [shown] = (await published("/resume")).entries;
  t.match(shown, { id: created.id, ...ENTRY, logo: { width: 960 } });
  t.notOk("id" in shown.logo, "no upload id for the website");
  t.notOk("createdAt" in shown);

  const next = await upload("logo");
  const changes = {
    kind: "hobby",
    organization: { name: "Verein", url: null },
    logo: next,
    title: null,
    tags: [],
    start: "2020-03",
    end: "2020-03",
  };
  const updated = await data("PUT", `/resume/${created.id}`, changes);
  t.match(updated, { ...changes, id: created.id, logo: { id: next } }, "one month is a period");
  t.equal(updated.createdAt, created.createdAt);
  t.same([await usageOf(logo), await usageOf(next)], ["released", "attached"]);

  await data("PUT", `/resume/${created.id}`, { ...changes, logo: null });
  t.equal(await usageOf(next), "released", "an entry without a logo lets go of it");
  await data("PUT", `/resume/${created.id}`, changes);

  await data("DELETE", `/resume/${created.id}`);
  t.equal(await usageOf(next), "released");
  t.same(await data("GET", "/resume"), []);
  t.same(await published("/resume"), { entries: [] });
  t.equal(purges(), 5, "every change empties the website's cache");
  t.same(await audited(), ["resume_entry.deleted"], "only deleting is worth the log");

  for (const id of [created.id, "nonsense"]) {
    const missing = { status: 404, message: "resume_entry_not_found" };
    t.same(await answer("PUT", `/resume/${id}`, ENTRY), missing);
    t.same(await answer("DELETE", `/resume/${id}`), missing);
  }
  t.equal(purges(), 5, "a refused change does not");
});

t.test("entries come newest first, ongoing before ended, later added before earlier", async (t) => {
  const { data } = await moduleApp(t);
  const add = (name: string, start: string, end: string | null) =>
    data("POST", "/resume", { ...ENTRY, organization: { name, url: null }, start, end });
  await add("ended", "2021-10", "2023-12");
  await add("oldest", "2015-09", null);
  await add("ongoing", "2021-10", null);
  await add("ongoing too", "2021-10", null);
  await add("ended first", "2021-10", "2022-01");
  await add("newest", "2024-01", "2024-02");
  t.same(
    (await data("GET", "/resume")).map(({ organization }: typeof ENTRY) => organization.name),
    ["newest", "ongoing too", "ongoing", "ended", "ended first", "oldest"],
  );
});

t.test("half an entry is refused, and the issue names the field", async (t) => {
  const { data, answer, purges } = await moduleApp(t);
  const cases: [string, object, string, string?][] = [
    ["no kind", { kind: undefined }, "kind"],
    ["an unknown kind", { kind: "sport" }, "kind"],
    [
      "no organization",
      { organization: { name: " ", url: null } },
      "organization.name",
      "required",
    ],
    ["no start", { start: undefined }, "start"],
    ["a day as start", { start: "2023-01-01" }, "start", "month_invalid"],
    ["a month there is not", { start: "2023-13" }, "start", "month_invalid"],
    ["an end before the start", { end: "2022-12" }, "end", "end_before_start"],
    ["one language", { title: { de: "Entwicklung", en: "" } }, "title.en", "required"],
    ["an empty tag", { tags: ["a", " "] }, "tags.1", "required"],
    ["a tag twice", { tags: ["React", "react"] }, "tags", "tag_duplicate"],
    [
      "a script as link",
      { organization: { name: "A", url: "javascript:alert(1)" } },
      "organization.url",
    ],
    [
      "a file as link",
      { organization: { name: "A", url: "file:///etc/passwd" } },
      "organization.url",
    ],
    ["a logo that is no id", { logo: "x" }, "logo"],
  ];
  for (const [name, changes, path, code] of cases) {
    t.match(
      await answer("POST", "/resume", { ...ENTRY, ...changes }),
      { status: 400, message: "validation_failed", issues: [{ path, ...(code && { code }) }] },
      name,
    );
  }
  t.same(await data("GET", "/resume"), []);
  t.equal(purges(), 0);
});

t.test("a logo has to be a ready upload for logos; nothing is saved without it", async (t) => {
  const { app, storage, data, answer, upload } = await moduleApp(t);

  const pending = await insertReady(app, storage, { purpose: "logo", state: "processing" });
  const refused = (logo: string) => answer("POST", "/resume", { ...ENTRY, logo });
  t.match(await refused("0".repeat(24)), { status: 404, message: "upload_not_found" });
  t.match(await refused(await upload("image")), { status: 404, message: "upload_not_found" });
  t.match(await refused(pending.id), { status: 409, message: "upload_not_ready" });
  t.same(await data("GET", "/resume"), []);

  const entry = await data("POST", "/resume", ENTRY);
  await answer("PUT", `/resume/${entry.id}`, { ...ENTRY, tags: [], logo: pending.id });
  t.same((await data("GET", "/resume"))[0].tags, ENTRY.tags, "a refused change changes nothing");
});
