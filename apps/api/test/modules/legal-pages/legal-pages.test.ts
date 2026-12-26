import { dayOf } from "@jg/content";
import t from "tap";
import { createLegalPagesRepository } from "../../../src/modules/legal-pages/repository.ts";
import { moduleApp } from "../../helpers/module.ts";

type Test = Parameters<typeof moduleApp>[0];
type Content = { de: string; en: string };

const DAY = 24 * 60 * 60 * 1000;
const day = (offset: number) => dayOf(new Date(Date.now() + offset * DAY));
const TODAY = day(0);
const text = (name: string): Content => ({ de: `# ${name}\n\nText`, en: `# ${name} (en)\n\nText` });
const EMPTY = { de: "", en: "" };

async function setUp(test: Test) {
  const module = await moduleApp(test);
  const { data } = module;
  const url = "/legal-pages/privacy";
  const save = async (content: Content) => {
    const { revision } = await data("GET", url);
    return data("PUT", `${url}/draft`, { revision, content });
  };
  const publish = async (content: Content, effectiveDate = TODAY) => {
    const { revision } = await save(content);
    return data("POST", `${url}/publish`, { revision, effectiveDate });
  };
  const versions = (): Promise<{ id: string; number: number; effectiveDate: string }[]> =>
    data("GET", `${url}/versions`);
  return { ...module, url, save, publish, versions };
}

t.test("both texts are there from the start, empty and not on the website", async (t) => {
  const { data, answer, published, app, url } = await setUp(t);
  t.match(await data("GET", "/legal-pages"), [
    { key: "imprint", state: "draft", effectiveDate: null },
    { key: "privacy", state: "draft", effectiveDate: null },
  ]);
  t.match(await data("GET", url), {
    key: "privacy",
    state: "draft",
    revision: 0,
    draft: EMPTY,
    published: null,
    missing: [
      { language: "de", reason: "required" },
      { language: "en", reason: "required" },
    ],
  });
  t.equal(await published("/legal-pages/privacy"), null);
  await t.rejects(app.legalPages.public("privacy"), {
    code: "legal_page_not_found",
    statusCode: 404,
  });
  t.same((await published("/navigation")).legalPages, []);
  t.match(await answer("GET", "/legal-pages/terms"), { status: 400, message: "validation_failed" });
  t.equal((await answer("DELETE", url)).status, 404, "there is no way to delete one");
});

t.test("publishing keeps a version with its date, and the website shows it", async (t) => {
  const { app, data, published, save, publish, versions, purges, audited } = await setUp(t);
  const saved = await save(text("Eins"));
  t.match(saved, { state: "draft", revision: 1, missing: [] });
  t.equal(purges(), 0, "a draft is nobody's business");

  const first = await publish(text("Eins"), day(-10));
  t.match(first, {
    state: "published",
    published: { number: 1, effectiveDate: day(-10), content: text("Eins") },
  });
  t.equal(purges(), 1);
  const shown = await published("/legal-pages/privacy");
  t.equal(shown.effectiveDate, day(-10));
  t.match(shown.html.de, /<h2 id="eins">Eins<\/h2>/);
  t.match(shown.html.en, /<h2 id="eins-en">/);
  t.same((await published("/navigation")).legalPages, ["privacy"]);

  await save(text("Zwei"));
  t.match(await data("GET", "/legal-pages"), [
    { key: "imprint", state: "draft" },
    { key: "privacy", state: "changed", effectiveDate: day(-10) },
  ]);
  t.match((await published("/legal-pages/privacy")).html.de, /Eins/, "until it is published");
  await publish(text("Zwei"), day(-10));
  t.match((await published("/legal-pages/privacy")).html.de, /Zwei/, "the same date is fine");
  t.match(await versions(), [
    { number: 2, effectiveDate: day(-10) },
    { number: 1, effectiveDate: day(-10) },
  ]);

  const same = await publish(text("Zwei"), TODAY);
  t.match(same, { state: "published", published: { number: 2, effectiveDate: day(-10) } });
  t.equal((await versions()).length, 2, "the same text makes no new version");
  const logged = await app.mongo.database
    .collection("audit-events")
    .countDocuments({ type: "legal_page.published" });
  t.equal(logged, 2);
  t.same(await audited(), []);
});

t.test("the date lies between the last version's and today", async (t) => {
  const { answer, url, save, publish, versions } = await setUp(t);
  const refused = async (effectiveDate: string) => {
    const { revision } = await save(text(effectiveDate));
    return answer("POST", `${url}/publish`, { revision, effectiveDate });
  };
  const invalid = {
    status: 422,
    message: "effective_date_invalid",
    issues: [{ path: "effectiveDate", code: "effective_date_invalid" }],
  };
  // Two days: tomorrow could become today while the test runs.
  t.same(await refused(day(2)), invalid);
  await publish(text("Eins"), day(-5));
  t.same(await refused(day(-6)), invalid);
  t.match(await refused("2026-02-30"), { status: 400, issues: [{ path: "effectiveDate" }] });
  await publish(text("Zwei"), day(-4));
  t.same(
    (await versions()).map(({ effectiveDate }) => effectiveDate),
    [day(-4), day(-5)],
  );
});

t.test("a missing language or an image can be saved, but not published", async (t) => {
  const { answer, url, save } = await setUp(t);
  const cases: [Content, { language: string; reason: string }[]][] = [
    [{ de: "Text", en: " " }, [{ language: "en", reason: "translation" }]],
    [
      { de: "![Logo](https://example.com/x.png)", en: "Text" },
      [{ language: "de", reason: "image" }],
    ],
    [
      { de: "", en: `![x](upload:${"a".repeat(24)})` },
      [
        { language: "de", reason: "translation" },
        { language: "en", reason: "image" },
      ],
    ],
  ];
  for (const [content, missing] of cases) {
    const page = await save(content);
    t.same(page.missing, missing);
    t.same(
      await answer("POST", `${url}/publish`, { revision: page.revision, effectiveDate: TODAY }),
      {
        status: 422,
        message: "legal_page_incomplete",
        issues: missing.map(({ language, reason }) => ({
          path: `content.${language}`,
          code: reason,
        })),
      },
    );
  }
  t.match(
    await answer("PUT", `${url}/draft`, {
      revision: 3,
      content: { de: "a".repeat(50_001), en: "" },
    }),
    { status: 400, issues: [{ path: "content.de" }] },
  );
});

t.test("of two tabs the second is told, whatever it does", async (t) => {
  const { app, data, answer, url, publish, versions } = await setUp(t);
  const { revision } = await publish(text("Eins"), day(-3));
  const [version] = await versions();
  const saved = await data("PUT", `${url}/draft`, { revision, content: text("Zwei") });

  const conflict = { status: 409, message: "legal_page_conflict" };
  const old = { revision };
  t.same(await answer("PUT", `${url}/draft`, { ...old, content: text("Drei") }), conflict);
  t.same(await answer("POST", `${url}/publish`, { ...old, effectiveDate: TODAY }), conflict);
  t.same(await answer("POST", `${url}/discard`, old), conflict);
  t.same(await answer("POST", `${url}/versions/${version!.id}/restore`, old), conflict);
  t.match(await data("GET", url), { revision: saved.revision, draft: text("Zwei") });

  // Both at once: the revision decides, and there is one version.
  const input = { revision: saved.revision, effectiveDate: TODAY };
  const results = await Promise.allSettled([
    app.legalPages.publish("privacy", input),
    app.legalPages.publish("privacy", input),
    app.legalPages.publish("privacy", input),
  ]);
  const codes = results.flatMap((result) =>
    result.status === "rejected" ? [result.reason.code] : [],
  );
  t.ok(
    codes.every((code) => code === "legal_page_conflict"),
    codes.join(),
  );
  t.same(
    (await versions()).map(({ number }) => number),
    [2, 1],
  );
});

t.test("a version stays as it was; restored it becomes the draft again", async (t) => {
  const { data, answer, published, url, save, publish, versions } = await setUp(t);
  t.same(await answer("POST", `${url}/discard`, { revision: 0 }), {
    status: 409,
    message: "legal_page_not_published",
  });
  await publish(text("Eins"), day(-9));
  await publish(text("Zwei"), day(-8));
  const [second, first] = await versions();
  const before = await data("GET", `${url}/versions/${first!.id}`);
  t.match(before, { number: 1, effectiveDate: day(-9), content: text("Eins") });

  const changed = await save(text("Drei"));
  const discarded = await data("POST", `${url}/discard`, { revision: changed.revision });
  t.match(discarded, { state: "published", draft: text("Zwei") });

  const restored = await data("POST", `${url}/versions/${first!.id}/restore`, {
    revision: discarded.revision,
  });
  t.match(restored, { state: "changed", draft: text("Eins"), published: { id: second!.id } });
  t.match((await published("/legal-pages/privacy")).html.de, /Zwei/, "the website waits");
  await publish(text("Eins"), day(-7));
  t.same(
    (await versions()).map(({ number, effectiveDate }) => [number, effectiveDate]),
    [
      [3, day(-7)],
      [2, day(-8)],
      [1, day(-9)],
    ],
  );
  t.same(await data("GET", `${url}/versions/${first!.id}`), before);
  for (const method of ["PUT", "DELETE"] as const) {
    t.equal((await answer(method, `${url}/versions/${first!.id}`, {})).status, 404, method);
  }

  const missing = { status: 404, message: "legal_version_not_found" };
  for (const id of ["nonsense", "0".repeat(24)]) {
    t.same(await answer("GET", `${url}/versions/${id}`), missing);
    t.same(await answer("POST", `${url}/versions/${id}/restore`, { revision: 0 }), missing);
  }
  t.same(await answer("GET", `/legal-pages/imprint/versions/${first!.id}`), missing, "not its own");
});

t.test("no version is ever dropped, unlike those of pages", async (t) => {
  const { publish, versions } = await setUp(t);
  for (let count = 1; count <= 22; count++) await publish(text(`Fassung ${count}`));
  t.equal((await versions()).length, 22);
});

t.test("a restart keeps the drafts", async (t) => {
  const { app, data, url, save } = await setUp(t);
  await save(text("Eins"));
  await createLegalPagesRepository(app.mongo.database).prepare();
  t.match(await data("GET", url), { revision: 1, draft: text("Eins") });
});
