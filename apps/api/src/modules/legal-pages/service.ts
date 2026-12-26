import {
  dayOf,
  hasMarkdownImages,
  LANGUAGES,
  LEGAL_PAGE_KEYS,
  type LegalPageKey,
  missingFields,
  renderMarkdown,
} from "@jg/content";
import { ObjectId } from "mongodb";
import type { Transaction } from "../../infrastructure/transaction.ts";
import { LegalPageError } from "./errors.ts";
import type { LegalPagesRepository, LegalVersionsRepository } from "./repository.ts";
import {
  type LegalContent,
  LegalContentSchema,
  type LegalDraftInput,
  type LegalPage,
  type LegalPageDocument,
  type LegalPageState,
  type LegalPageSummary,
  type LegalPublication,
  type LegalVersion,
  type LegalVersionDocument,
  type LegalVersionSummary,
  type MissingText,
  type PublicLegalPage,
} from "./schemas.ts";

export type LegalPagesDependencies = {
  transaction: Transaction;
  pages: LegalPagesRepository;
  versions: LegalVersionsRepository;
  siteUrl: string;
};

const sameText = (a: LegalContent, b: LegalContent) =>
  LANGUAGES.every((language) => a[language] === b[language]);

function stateOf(page: LegalPageDocument, latest: LegalVersionDocument | null): LegalPageState {
  if (!latest) return "draft";
  return sameText(page.draft, latest.content) ? "published" : "changed";
}

/** Empty languages, then languages with an image. */
function missingOf(draft: LegalContent): MissingText[] {
  return [
    ...missingFields(LegalContentSchema, draft).map(({ language, reason }) => ({
      language: language!,
      reason: reason as "required" | "translation",
    })),
    ...LANGUAGES.filter((language) => hasMarkdownImages(draft[language])).map((language) => ({
      language,
      reason: "image" as const,
    })),
  ];
}

const toSummary = (version: LegalVersionDocument): LegalVersionSummary => ({
  id: version._id.toHexString(),
  number: version.number,
  effectiveDate: version.effectiveDate,
  at: version.at.toISOString(),
});

const toVersion = (version: LegalVersionDocument): LegalVersion => ({
  ...toSummary(version),
  content: version.content,
});

function toPage(page: LegalPageDocument, latest: LegalVersionDocument | null): LegalPage {
  return {
    key: page._id,
    state: stateOf(page, latest),
    revision: page.revision,
    draft: page.draft,
    published: latest && toVersion(latest),
    missing: missingOf(page.draft),
    updatedAt: page.updatedAt.toISOString(),
  };
}

export function createLegalPagesService({
  transaction,
  pages,
  versions,
  siteUrl,
}: LegalPagesDependencies) {
  async function load(key: LegalPageKey) {
    const [page, latest] = await Promise.all([pages.get(key), versions.latest(key)]);
    return { page, latest };
  }

  async function get(key: LegalPageKey): Promise<LegalPage> {
    const { page, latest } = await load(key);
    return toPage(page, latest);
  }

  async function saveDraft(key: LegalPageKey, { revision, content }: LegalDraftInput) {
    if (!(await pages.change(key, revision, content))) throw LegalPageError("legal_page_conflict");
    return get(key);
  }

  async function findVersion(key: LegalPageKey, id: string): Promise<LegalVersionDocument> {
    const version = ObjectId.isValid(id) ? await versions.find(new ObjectId(id), key) : null;
    if (!version) throw LegalPageError("legal_version_not_found");
    return version;
  }

  return {
    get,

    async list(): Promise<LegalPageSummary[]> {
      return Promise.all(
        LEGAL_PAGE_KEYS.map(async (key) => {
          const { page, latest } = await load(key);
          return {
            key,
            state: stateOf(page, latest),
            effectiveDate: latest?.effectiveDate ?? null,
            updatedAt: page.updatedAt.toISOString(),
          };
        }),
      );
    },

    /** Saves whatever is typed, unless someone saved since `revision`. */
    saveDraft,

    /**
     * Keeps the draft as a new version, which the website shows from then on. A draft that equals
     * the last one makes none, whatever its date.
     */
    async publish(
      key: LegalPageKey,
      { revision, effectiveDate }: LegalPublication,
    ): Promise<{ page: LegalPage; changed: boolean }> {
      const page = await pages.get(key);
      if (page.revision !== revision) throw LegalPageError("legal_page_conflict");
      const missing = missingOf(page.draft);
      if (missing.length > 0) {
        throw LegalPageError("legal_page_incomplete", {
          issues: missing.map(({ language, reason }) => ({
            path: `content.${language}`,
            code: reason,
          })),
        });
      }
      // Read after the page: a publication in between changed the revision and is noticed below.
      const latest = await versions.latest(key);
      if (stateOf(page, latest) === "published") {
        return { page: toPage(page, latest), changed: false };
      }
      const now = new Date();
      if (effectiveDate > dayOf(now) || (latest && effectiveDate < latest.effectiveDate)) {
        throw LegalPageError("effective_date_invalid", {
          issues: [{ path: "effectiveDate", code: "effective_date_invalid" }],
        });
      }
      await transaction(async (session) => {
        if (!(await pages.change(key, revision, page.draft, session))) {
          throw LegalPageError("legal_page_conflict");
        }
        await versions.insert(
          {
            _id: new ObjectId(),
            page: key,
            number: (latest?.number ?? 0) + 1,
            content: page.draft,
            effectiveDate,
            at: now,
          },
          session,
        );
      });
      return { page: await get(key), changed: true };
    },

    /** The draft back to the last version; `revision` as for `saveDraft`. */
    async discard(key: LegalPageKey, revision: number): Promise<LegalPage> {
      const latest = await versions.latest(key);
      if (!latest) throw LegalPageError("legal_page_not_published");
      return saveDraft(key, { revision, content: latest.content });
    },

    /** Every version, newest first; each applied until the next one's date. */
    async listVersions(key: LegalPageKey): Promise<LegalVersionSummary[]> {
      return (await versions.list(key)).map(toSummary);
    },

    async getVersion(key: LegalPageKey, id: string): Promise<LegalVersion> {
      return toVersion(await findVersion(key, id));
    },

    /** A version as the new draft; the website changes only with the next publication. */
    async restore(key: LegalPageKey, id: string, revision: number): Promise<LegalPage> {
      const { content } = await findVersion(key, id);
      return saveDraft(key, { revision, content });
    },

    /** The texts the website shows and links in its footer, in the footer's order. */
    async published(): Promise<LegalPageKey[]> {
      const keys = await versions.published();
      return LEGAL_PAGE_KEYS.filter((key) => keys.includes(key));
    },

    /** What the website shows. */
    async public(key: LegalPageKey): Promise<PublicLegalPage> {
      const latest = await versions.latest(key);
      if (!latest) throw LegalPageError("legal_page_not_found");
      const { content, effectiveDate } = latest;
      const html = (language: "de" | "en") =>
        renderMarkdown(content[language], { language, images: {}, siteUrl });
      return { effectiveDate, html: { de: html("de"), en: html("en") } };
    },
  };
}

export type LegalPagesService = ReturnType<typeof createLegalPagesService>;
