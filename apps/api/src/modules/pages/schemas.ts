import type { Block } from "@jg/blocks/schema";
import type { SingletonMeta, SubpageMeta } from "@jg/content";
import type { ObjectId } from "mongodb";

/** What a page holds, in its draft and its published state alike. */
export type PageContent = {
  meta: SingletonMeta | SubpageMeta;
  blocks: Block[];
  /** Values of the collection's properties, by property id; only on subpages. */
  properties: Record<string, unknown>;
};

/**
 * A page of a collection. Phase 3 builds it in two steps: collections (A2) create and delete pages
 * and keep their property values in line; drafts, publishing and versions follow with A4.
 */
export type PageDocument = {
  _id: ObjectId;
  collectionId: ObjectId;
  kind: "singleton" | "subpage";
  draft: PageContent;
  published: (PageContent & { at: Date }) | null;
  /** Grows with every saved draft, so two tabs cannot overwrite each other unseen. */
  revision: number;
  /** The place in a multiton sorted by hand. */
  order: number;
  createdAt: Date;
  updatedAt: Date;
};

/** The references of a page's uploads, as `uploads.sync` takes them. */
export const pageRefs = (id: ObjectId) => ({
  draft: `page:${id.toHexString()}:draft`,
  published: `page:${id.toHexString()}:published`,
});
