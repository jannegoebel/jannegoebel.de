import { createAnchors, type PropertyDefinition, type ResolvedImage } from "@jg/content";
import type { ResolveContext } from "../src/schema.ts";

export const LAKE = "6762f1a2b3c4d5e6f7a8b9c0";
export const LOGO = "6762f1a2b3c4d5e6f7a8b9c1";
export const GONE = "aaaaaaaaaaaaaaaaaaaaaaaa";

export const IMAGES: Record<string, ResolvedImage> = {
  [LAKE]: {
    url: "https://s3.example.test/lake/1920.webp",
    width: 1920,
    height: 1080,
    color: "#336699",
    variants: [
      { width: 480, url: "https://s3.example.test/lake/480.webp" },
      { width: 1920, url: "https://s3.example.test/lake/1920.webp" },
    ],
  },
  [LOGO]: {
    url: "https://s3.example.test/logo/480.webp",
    width: 480,
    height: 480,
    color: null,
    variants: [{ width: 480, url: "https://s3.example.test/logo/480.webp" }],
  },
};

export const DEFINITIONS: PropertyDefinition[] = [
  {
    id: "status",
    name: { de: "Status", en: "Status" },
    type: "select",
    translatable: false,
    options: [{ id: "live", label: { de: "live", en: "live" }, color: "red" }],
  },
  { id: "role", name: { de: "Rolle", en: "Role" }, type: "text", translatable: true },
  { id: "link", name: { de: "Zur Seite", en: "Visit" }, type: "url" },
  { id: "logo", name: { de: "Logo", en: "Logo" }, type: "image" },
];

export function context(overrides: Partial<ResolveContext> = {}): ResolveContext {
  const language = overrides.language ?? "de";
  return {
    language,
    images: IMAGES,
    anchors: createAnchors(language),
    siteUrl: "https://jannegoebel.de",
    properties: {
      definitions: DEFINITIONS,
      values: {
        status: "live",
        role: { de: "Entwicklung", en: "Development" },
        link: "https://github.com/jannegoebel",
        logo: LOGO,
      },
    },
    ...overrides,
  };
}

export const t = (de: string, en = de) => ({ de, en });
export const empty = t("");
