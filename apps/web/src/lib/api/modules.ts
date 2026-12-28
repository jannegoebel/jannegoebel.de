/** The content of the modules, which `resolve` does not bring along. */
import type { LegalPageKey } from "@jg/content";
import { withoutView } from "../modules.ts";
import {
  apiCache,
  dataOf,
  getContact,
  getLandmarks,
  getLegalPage,
  getProfileImages,
  getQuizQuestions,
  getResume,
  type PublicContact,
  type PublicImage,
  type PublicLandmarks,
  type PublicLegalPage,
  type PublicQuizQuestions,
  type PublicResolved,
  type PublicResume,
} from "./client.ts";

type Module = Extract<PublicResolved, { kind: "module" }>;

/** A module's tab with what it shows. */
export type ModulePage = Omit<Module, "module"> &
  (
    | { module: "jannegram"; landmarks: PublicLandmarks["landmarks"] }
    | { module: "resume"; resume: PublicResume }
    | { module: "quiz"; questions: PublicQuizQuestions["questions"] }
    | { module: "contact"; contact: PublicContact; images: PublicImage[] }
    | { module: LegalPageKey; legal: PublicLegalPage }
  );

/** Every question of the quiz, through the cache; a round is drawn from them for each visit. */
export async function quizQuestions(): Promise<PublicQuizQuestions["questions"]> {
  const { questions } = await apiCache.get("quiz", () =>
    dataOf(getQuizQuestions({ throwOnError: true })),
  );
  return questions;
}

/**
 * Asks for the content of a module's tab, through the cache in draft mode too: modules have no
 * drafts. Throws when the API does not answer. Home has a route of its own and is none here.
 */
export async function withContent(
  resolved: PublicResolved,
): Promise<Exclude<PublicResolved, Module> | ModulePage> {
  if (resolved.kind !== "module") return resolved;
  switch (resolved.module) {
    case "jannegram": {
      const { landmarks } = await apiCache.get("landmarks", () =>
        dataOf(getLandmarks({ throwOnError: true })),
      );
      return { ...resolved, module: "jannegram", landmarks };
    }
    case "resume": {
      const resume = await apiCache.get("resume", () => dataOf(getResume({ throwOnError: true })));
      return { ...resolved, module: "resume", resume };
    }
    case "quiz":
      return { ...resolved, module: "quiz", questions: await quizQuestions() };
    case "contact": {
      const [contact, { images }] = await Promise.all([
        apiCache.get("contact", () => dataOf(getContact({ throwOnError: true }))),
        apiCache.get("profile-images", () => dataOf(getProfileImages({ throwOnError: true }))),
      ]);
      return { ...resolved, module: "contact", contact, images };
    }
    // Resolved only once it is published, so there is a version.
    case "imprint":
    case "privacy": {
      const key = resolved.module;
      const legal = await apiCache.get(`legal-page:${key}`, () =>
        dataOf(getLegalPage({ path: { key }, throwOnError: true })),
      );
      return { ...resolved, module: key, legal };
    }
    default:
      return withoutView(resolved);
  }
}
