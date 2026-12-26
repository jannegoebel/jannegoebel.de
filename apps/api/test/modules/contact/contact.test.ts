import t from "tap";
import { moduleApp } from "../../helpers/module.ts";

const GITHUB = {
  type: "link",
  label: { de: "GitHub", en: "GitHub" },
  url: "https://github.com/example",
  icon: { set: "simple-icons", name: "github" },
};
const MAIL = {
  type: "email",
  label: { de: "E-Mail", en: "Email" },
  url: "mailto:info@example.com",
  icon: { set: "lucide", name: "mail" },
};
const PHONE = {
  type: "phone",
  label: { de: "Telefon", en: "Phone" },
  url: "tel:+4900000000",
  icon: { set: "lucide", name: "phone" },
};

t.test("a contact method is saved, shown at once, replaced and deleted", async (t) => {
  const { data, answer, published, purges, audited } = await moduleApp(t);
  const github = await data("POST", "/contact-methods", GITHUB);
  t.match(github, { ...GITHUB, icon: { ...GITHUB.icon, title: "GitHub", style: "fill" } });
  const mail = await data("POST", "/contact-methods", MAIL);

  const { methods } = await published("/contact");
  t.match(methods, [
    { type: "link", label: GITHUB.label, url: GITHUB.url, icon: { style: "fill" } },
    { type: "email", label: MAIL.label, url: MAIL.url, icon: { style: "line" } },
  ]);
  t.same(Object.keys(methods[0]), ["type", "label", "url", "icon"], "only what the website draws");
  t.same(Object.keys(methods[0].icon), ["style", "paths"]);

  const linkedin = { ...GITHUB, icon: { set: "custom", name: "linkedin" } };
  t.match(await data("PUT", `/contact-methods/${github.id}`, linkedin), {
    id: github.id,
    icon: { title: "LinkedIn" },
  });
  t.same(
    (await data("GET", "/contact-methods")).map(({ id }: { id: string }) => id),
    [github.id, mail.id],
    "it stays where it was",
  );

  await data("DELETE", `/contact-methods/${github.id}`);
  t.match(await data("GET", "/contact-methods"), [{ id: mail.id }]);
  t.equal(purges(), 4);
  t.same(await audited(), ["contact_method.deleted"]);

  for (const id of [github.id, "nonsense"]) {
    const missing = { status: 404, message: "contact_method_not_found" };
    t.same(await answer("PUT", `/contact-methods/${id}`, GITHUB), missing);
    t.same(await answer("DELETE", `/contact-methods/${id}`), missing);
  }
});

t.test("the order is set as a whole, and new ones come last", async (t) => {
  const { data, answer, published } = await moduleApp(t);
  const ids: string[] = [];
  for (const method of [GITHUB, MAIL, PHONE]) {
    ids.push((await data("POST", "/contact-methods", method)).id);
  }
  const [github, mail, phone] = ids as [string, string, string];
  const order = (contactMethods: string[]) => ({ contactMethods });
  const listed = async () =>
    (await data("GET", "/contact-methods")).map(({ id }: { id: string }) => id);

  const sorted = await data("PUT", "/contact-methods/order", order([phone, github, mail]));
  t.same(
    sorted.map(({ id }: { id: string }) => id),
    [phone, github, mail],
  );
  t.same(
    (await published("/contact")).methods.map(({ type }: { type: string }) => type),
    ["phone", "link", "email"],
  );

  await data("DELETE", `/contact-methods/${phone}`);
  const added = (await data("POST", "/contact-methods", PHONE)).id;
  t.same(await listed(), [github, mail, added], "last, although one before it is gone");

  const outdated = { status: 409, message: "contact_methods_outdated" };
  for (const list of [
    [github, mail],
    [github, mail, phone],
    [github, mail, added, added],
    [github, github, mail],
    [],
  ]) {
    t.same(await answer("PUT", "/contact-methods/order", order(list)), outdated);
  }
  t.same(await listed(), [github, mail, added]);
});

t.test("each type takes its own kind of address and nothing else", async (t) => {
  const { answer } = await moduleApp(t);
  const refused: [object, string][] = [
    [GITHUB, "javascript:alert(1)"],
    [GITHUB, "JavaScript:alert(1)//https://example.com"],
    [GITHUB, "data:text/html,x"],
    [GITHUB, "http://example.com"],
    [GITHUB, "https://"],
    [GITHUB, "github.com/example"],
    [GITHUB, MAIL.url],
    [MAIL, "info@example.com"],
    [MAIL, "mailto:"],
    [MAIL, "mailto:info@example.com?bcc=other@example.com"],
    [MAIL, "javascript:alert(1)"],
    [PHONE, "+4900000000"],
    [PHONE, "tel:0800 CALL"],
    [PHONE, "javascript:alert(1)"],
  ];
  for (const [method, url] of refused) {
    t.match(
      await answer("POST", "/contact-methods", { ...method, url }),
      {
        status: 400,
        message: "validation_failed",
        issues: [{ path: "url", code: "url_invalid" }],
      },
      url,
    );
  }
  for (const [method, url] of [
    [GITHUB, " https://example.com/a?b=c "],
    [PHONE, "tel:0800123456"],
  ] as const) {
    t.match(await answer("POST", "/contact-methods", { ...method, url }), { status: 200 }, url);
  }
});

t.test("label and icon are needed", async (t) => {
  const { data, answer } = await moduleApp(t);
  t.match(await answer("POST", "/contact-methods", { ...MAIL, label: { de: "E-Mail", en: " " } }), {
    status: 400,
    issues: [{ path: "label.en", code: "required" }],
  });
  t.match(
    await answer("POST", "/contact-methods", { ...MAIL, icon: { set: "own", name: "mail" } }),
    {
      status: 400,
      issues: [{ path: "icon.set" }],
    },
  );
  const unknown = {
    status: 422,
    message: "icon_not_found",
    issues: [{ path: "icon", code: "icon_not_found" }],
  };
  const gone = { ...MAIL, icon: { set: "simple-icons", name: "linkedin" } };
  t.same(await answer("POST", "/contact-methods", gone), unknown);
  const { id } = await data("POST", "/contact-methods", MAIL);
  t.same(await answer("PUT", `/contact-methods/${id}`, gone), unknown);
  t.match(await data("GET", "/contact-methods"), [{ icon: { name: "mail" } }]);
});

t.test("an icon its set dropped is replaced by the one of its type", async (t) => {
  const { app, data, published } = await moduleApp(t);
  for (const method of [GITHUB, MAIL, PHONE]) await data("POST", "/contact-methods", method);
  // As an update of the packages would leave them.
  await app.mongo.database
    .collection("contact-methods")
    .updateMany({}, { $set: { "icon.name": "dropped" } });
  t.match(await data("GET", "/contact-methods"), [
    { icon: { set: "lucide", name: "globe" } },
    { icon: { set: "lucide", name: "mail" } },
    { icon: { set: "lucide", name: "phone" } },
  ]);
  t.equal((await published("/contact")).methods.length, 3);
});
