import { MODULES, type ModuleKey, pathOf, SORTABLE_MODULES } from "@jg/content";
import { type MongoClient, ObjectId } from "mongodb";
import type { CollectionsRepository } from "../collections/repository.ts";
import type { CollectionDocument } from "../collections/schemas.ts";
import type { LegalPagesService } from "../legal-pages/service.ts";
import { NavigationError } from "./errors.ts";
import type { NavigationRepository } from "./repository.ts";
import type {
  Navigation,
  NavigationEntry,
  NavigationInput,
  PublicNavigation,
  StoredEntry,
} from "./schemas.ts";

export type NavigationDependencies = {
  client: MongoClient;
  navigation: NavigationRepository;
  collections: CollectionsRepository;
  legalPages: Pick<LegalPagesService, "published">;
};

const isSortable = (key: string): key is ModuleKey =>
  (SORTABLE_MODULES as readonly string[]).includes(key);

export function createNavigationService({
  client,
  navigation,
  collections,
  legalPages,
}: NavigationDependencies) {
  /**
   * The stored order, without what is gone, and with what is new at the end: module tabs the code
   * added, shown, then collections made since, hidden as they start. Nothing has to be migrated.
   */
  async function current(): Promise<NavigationEntry[]> {
    const [stored, documents] = await Promise.all([navigation.get(), collections.list()]);
    const byId = new Map(documents.map((document) => [document._id.toHexString(), document]));
    const shown = stored?.modules ?? {};
    const entries: NavigationEntry[] = [];
    const placed = new Set<string>();

    const addModule = (key: ModuleKey) => {
      if (placed.has(key)) return;
      placed.add(key);
      const { label, slug } = MODULES[key];
      entries.push({ kind: "module", key, label, slug, visible: shown[key] ?? true });
    };
    const addCollection = (document: CollectionDocument) => {
      const id = document._id.toHexString();
      if (placed.has(id)) return;
      placed.add(id);
      const { key, type, label, slug, visible } = document;
      entries.push({ kind: "collection", id, key, type, label, slug, visible });
    };

    for (const entry of stored?.entries ?? []) {
      if (entry.kind === "module") {
        if (isSortable(entry.key)) addModule(entry.key);
      } else {
        const document = byId.get(entry.id.toHexString());
        if (document) addCollection(document);
      }
    }
    for (const key of SORTABLE_MODULES) addModule(key);
    for (const document of documents) addCollection(document);
    return entries;
  }

  return {
    async get(): Promise<Navigation> {
      return { entries: await current() };
    },

    /**
     * A new order and visibility for every entry at once. An entry missing from the list means
     * the dashboard is behind, e.g. a collection was made in another tab.
     */
    async set(input: NavigationInput): Promise<Navigation> {
      const before = await current();
      const idOf = (entry: { kind: string; key?: string; id?: string }) =>
        entry.kind === "module" ? entry.key! : entry.id!;
      const known = new Map(before.map((entry) => [idOf(entry), entry]));

      const unknown = input.entries
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => {
          const match = known.get(idOf(entry));
          return !match || match.kind !== entry.kind;
        });
      if (unknown.length > 0) {
        throw NavigationError("navigation_entry_unknown", {
          issues: unknown.map(({ index }) => ({
            path: `entries.${index}`,
            code: "navigation_entry_unknown",
          })),
        });
      }
      const sent = new Set(input.entries.map(idOf));
      if (sent.size !== input.entries.length || sent.size !== known.size) {
        throw NavigationError("navigation_outdated");
      }

      const entries: StoredEntry[] = input.entries.map((entry) =>
        entry.kind === "module"
          ? { kind: "module", key: entry.key }
          : { kind: "collection", id: new ObjectId(entry.id) },
      );
      const modules = Object.fromEntries(
        input.entries
          .filter((entry) => entry.kind === "module")
          .map((entry) => [entry.key, entry.visible]),
      );
      const session = client.startSession();
      try {
        await session.withTransaction(async () => {
          await navigation.save({ entries, modules, updatedAt: new Date() }, session);
          for (const entry of input.entries) {
            if (entry.kind !== "collection") continue;
            const previous = known.get(entry.id);
            if (previous?.visible !== entry.visible) {
              await collections.update(new ObjectId(entry.id), { visible: entry.visible }, session);
            }
          }
        });
      } finally {
        await session.endSession();
      }
      return { entries: await current() };
    },

    /** What the website links: the visible entries with their paths, and the published legal texts. */
    async public(): Promise<PublicNavigation> {
      const [entries, published] = await Promise.all([current(), legalPages.published()]);
      return {
        entries: entries
          .filter((entry) => entry.visible)
          .map((entry) => ({
            kind: entry.kind,
            key: entry.key,
            label: entry.label,
            path: { de: pathOf("de", entry.slug.de), en: pathOf("en", entry.slug.en) },
          })),
        legalPages: published,
      };
    },
  };
}

export type NavigationService = ReturnType<typeof createNavigationService>;
