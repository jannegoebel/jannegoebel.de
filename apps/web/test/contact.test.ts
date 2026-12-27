import assert from "node:assert/strict";
import { test } from "node:test";
import { anyOf, profileUrls } from "../src/lib/contact.ts";

test("any of the images, each as likely as the others, or none", () => {
  const images = ["a", "b", "c"];
  assert.deepEqual(
    [0, 0.34, 0.999].map((value) => anyOf(images, () => value)),
    images,
  );
  assert.ok(images.includes(anyOf(images)!));
  assert.equal(anyOf([]), undefined);
});

test("only links are profiles, not a mail address or a phone number", () => {
  const method = (type: "link" | "email" | "phone", url: string) => ({
    type,
    url,
    label: { de: type, en: type },
    icon: { style: "line" as const, paths: [] },
  });
  const methods = [
    method("email", "mailto:info@example.com"),
    method("link", "https://github.com/example"),
    method("phone", "tel:+4912345678"),
    method("link", "https://example.com/@janne"),
    // As it was typed; the API takes it.
    method("link", "Https://example.com/profile"),
  ];
  assert.deepEqual(profileUrls(methods), [
    "https://github.com/example",
    "https://example.com/@janne",
    "Https://example.com/profile",
  ]);
});
