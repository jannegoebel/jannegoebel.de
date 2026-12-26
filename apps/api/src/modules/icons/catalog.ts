import type { SimpleIcon } from "simple-icons";
import type { Icon, IconRef } from "./schemas.ts";
import { type IconNode, shapeToPath } from "./shapes.ts";

/** An icon with the other words that find it. */
export type CatalogIcon = Icon & { terms: string[] };

/** The icons neither set has. Simple Icons no longer has LinkedIn. */
const CUSTOM: CatalogIcon[] = [
  {
    set: "custom",
    name: "linkedin",
    title: "LinkedIn",
    style: "fill",
    paths: [
      "M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM5.2 9.6v9.2h2.9V9.6ZM6.65 5.2a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4ZM10 9.6v9.2h2.9v-4.9c0-1.3.6-2 1.65-2s1.5.8 1.5 2.1v4.8H19v-5.5c0-2.6-1.3-3.9-3.2-3.9-1.4 0-2.3.7-2.9 1.6V9.6Z",
    ],
    terms: [],
  },
];

/** What contacts usually need, shown before anyone searches. */
export const SUGGESTED_ICONS: IconRef[] = [
  ...["mail", "phone", "globe", "link"].map((name) => ({ set: "lucide" as const, name })),
  { set: "custom", name: "linkedin" },
  ...["github", "gitlab", "xing", "x", "mastodon", "spotify", "instagram", "youtube"].map(
    (name) => ({ set: "simple-icons" as const, name }),
  ),
];

/** `git-branch` → `Git branch`. */
const titleOf = (name: string) => {
  const words = name.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Every icon of every set; about 6 MB, so it is loaded when something first asks for one. */
export async function loadIcons(): Promise<CatalogIcon[]> {
  const json = { with: { type: "json" } } as const;
  const [brands, brandData, nodes, tags] = await Promise.all([
    import("simple-icons"),
    import("simple-icons/icons.json", json),
    import("lucide-static/icon-nodes.json", json),
    import("lucide-static/tags.json", json),
  ]);
  const aliases = new Map(
    brandData.default.map(({ slug, aliases: other }) => [
      slug,
      [...(other?.aka ?? []), ...(other?.old ?? [])],
    ]),
  );
  const tagsOf = tags.default as Record<string, string[]>;
  return [
    // The types add a default export that the module does not have.
    ...(Object.values(brands) as SimpleIcon[]).map(({ slug, title, path }): CatalogIcon => ({
      set: "simple-icons",
      name: slug,
      title,
      style: "fill",
      paths: [path],
      terms: aliases.get(slug)!,
    })),
    ...Object.entries(nodes.default as unknown as Record<string, IconNode[]>).map(
      ([name, elements]): CatalogIcon => ({
        set: "lucide",
        name,
        title: titleOf(name),
        style: "line",
        paths: elements.map(shapeToPath),
        terms: tagsOf[name]!,
      }),
    ),
    ...CUSTOM,
  ];
}
