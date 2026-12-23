import type { ClientSession, ObjectId } from "mongodb";
import type { SlugHistoryRepository } from "../slug-history/repository.ts";
import type { UploadsService } from "../uploads/service.ts";
import type { PagesRepository, TemplatesRepository, VersionsRepository } from "./repository.ts";
import { type PageDocument, pageRefs, templateRef, versionRef } from "./schemas.ts";

export type CleanupDependencies = {
  pages: PagesRepository;
  versions: VersionsRepository;
  templates: TemplatesRepository;
  slugHistory: SlugHistoryRepository;
  uploads: Pick<UploadsService, "dropRef">;
};

/**
 * Deletes a page with its versions and old addresses. Its images are only released: the cleanup
 * deletes them 7 days later, unless something uses them again.
 */
export async function removePage(
  { pages, versions, slugHistory, uploads }: CleanupDependencies,
  page: Pick<PageDocument, "_id">,
  session: ClientSession,
) {
  const refs = pageRefs(page._id);
  await uploads.dropRef(refs.draft, { session });
  await uploads.dropRef(refs.published, { session });
  for (const version of await versions.listFor(page._id, session)) {
    await uploads.dropRef(versionRef(version._id), { session });
    await versions.delete(version._id, session);
  }
  await slugHistory.removeFor(page._id, session);
  await pages.delete(page._id, session);
}

/** Everything a collection holds: its pages and templates. */
export async function removeCollectionContent(
  dependencies: CleanupDependencies,
  collectionId: ObjectId,
  session: ClientSession,
) {
  for (const page of await dependencies.pages.listByCollection(collectionId, session)) {
    await removePage(dependencies, page, session);
  }
  for (const template of await dependencies.templates.list(collectionId, session)) {
    await dependencies.uploads.dropRef(templateRef(template._id), { session });
    await dependencies.templates.delete(template._id, session);
  }
}
