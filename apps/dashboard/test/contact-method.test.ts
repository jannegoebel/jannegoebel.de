import assert from "node:assert/strict";
import { test } from "node:test";
import type { ContactMethod, Icon } from "../src/lib/api/internal/types.gen.ts";
import {
  contactForm,
  contactInput,
  contactProblems,
  type ContactType,
  contactUrl,
  suggestedIcon,
} from "../src/lib/modules/contact-method.ts";

const icon = (set: Icon["set"], name: string): Icon => ({
  set,
  name,
  title: name,
  style: "line",
  paths: ["M0 0"],
});
const ICONS = [
  icon("lucide", "mail"),
  icon("lucide", "phone"),
  icon("lucide", "globe"),
  icon("lucide", "link"),
  icon("custom", "linkedin"),
  icon("simple-icons", "github"),
  icon("simple-icons", "x"),
];
const LABEL = { de: "Profil", en: "Profile" };

test("a contact method goes through the form unchanged, without its prefix in the field", () => {
  const method: ContactMethod = {
    id: "a",
    type: "email",
    label: { de: "E-Mail", en: "Email" },
    url: "mailto:info@example.com",
    icon: ICONS[0]!,
    createdAt: "2026-12-26T10:00:00.000Z",
    updatedAt: "2026-12-26T10:00:00.000Z",
  };
  const form = contactForm(method);
  assert.equal(form.address, "info@example.com");
  assert.deepEqual(contactInput(form, form.icon!), {
    type: "email",
    label: method.label,
    url: method.url,
    icon: { set: "lucide", name: "mail" },
  });
});

test("addresses get their prefix once; separators in numbers go", () => {
  assert.equal(contactUrl("link", " https://example.com "), "https://example.com");
  assert.equal(contactUrl("email", "MAILTO:info@example.com"), "mailto:info@example.com");
  assert.equal(contactUrl("phone", "+49 (0)30 123-456/7"), "tel:+49301234567");
  assert.equal(contactUrl("phone", "0049 (0)30 123456"), "tel:+4930123456");
  assert.equal(contactUrl("phone", "(+49) (0)30 123456"), "tel:+4930123456");
  assert.equal(contactUrl("phone", "(030) 123 456"), "tel:030123456");
  assert.equal(contactUrl("phone", "tel: +49 30 123"), "tel:+4930123");
});

test("each type takes only its own kind of address", () => {
  const codes = (type: ContactType, address: string) =>
    contactProblems({ type, address, label: LABEL, icon: null }, ICONS[0]!).map(({ code }) => code);
  const valid: [ContactType, string][] = [
    ["link", "https://github.com/beispiel"],
    ["email", "vor.nach+web@mail.example.com"],
    ["phone", "+49 30 123456"],
  ];
  for (const [type, address] of valid) assert.deepEqual(codes(type, address), [], address);
  const invalid: [ContactType, string][] = [
    ["link", "http://example.com"],
    ["link", "javascript:alert(1)"],
    ["link", "info@example.com"],
    ["email", "info@example"],
    ["email", "a@example.com,b@example.com"],
    ["email", "info@example.com?subject=x"],
    ["phone", "12"],
    ["phone", "030 CALL"],
  ];
  for (const [type, address] of invalid) {
    assert.deepEqual(codes(type, address), ["url_invalid"], address);
  }
  assert.deepEqual(codes("link", " "), ["required"]);
});

test("the label is needed in both languages, and an icon", () => {
  const problems = (label: { de: string; en: string }) =>
    contactProblems({ type: "link", address: "https://example.com", label, icon: null }, null).map(
      ({ path, code }) => `${path} ${code}`,
    );
  assert.deepEqual(problems({ de: "", en: "" }), [
    "label.de required",
    "label.en required",
    "icon icon_missing",
  ]);
  assert.deepEqual(problems({ de: "Profil", en: "" }), [
    "label.en missing_en",
    "icon icon_missing",
  ]);
});

test("the suggested icon follows the type and the domain", () => {
  const name = (type: ContactType, address = "") => suggestedIcon({ type, address }, ICONS)?.name;
  assert.equal(name("email", "x@github.com"), "mail");
  assert.equal(name("phone"), "phone");
  assert.equal(name("link"), "globe");
  assert.equal(name("link", "https://www.linkedin.com/in/beispiel"), "linkedin");
  assert.equal(name("link", "https://github.com/beispiel"), "github");
  assert.equal(name("link", "https://x.com/beispiel"), "x");
  // Neither a part of a name nor a sign of the general set.
  assert.equal(name("link", "https://notgithub.com"), "globe");
  assert.equal(name("link", "https://link.example.com"), "globe");
  assert.equal(suggestedIcon({ type: "link", address: "" }, []), null);
});
