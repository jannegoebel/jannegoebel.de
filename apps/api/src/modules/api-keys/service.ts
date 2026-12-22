import { MongoServerError, ObjectId } from "mongodb";
import { ApiKeyError } from "./errors.ts";
import { generateApiKey, hashApiKey, looksLikeApiKey, prefixOf } from "./key.ts";
import { type ApiKeysRepository, NAME_INDEX } from "./repository.ts";
import type { ApiKey, ApiKeyDocument, ApiKeyInput, NewApiKey } from "./schemas.ts";

const DUPLICATE_KEY = 11000;

/** The last use is for people to look at, so it need not be written on every request. */
export const LAST_USED_INTERVAL_MS = 5 * 60 * 1000;

function toApiKey({ _id, name, prefix, createdAt, lastUsedAt }: ApiKeyDocument): ApiKey {
  return {
    id: _id.toHexString(),
    name,
    prefix,
    createdAt: createdAt.toISOString(),
    lastUsedAt: lastUsedAt && lastUsedAt.toISOString(),
  };
}

function newDocument(name: string, key: { hash: string; prefix: string }): ApiKeyDocument {
  const now = new Date();
  return { _id: new ObjectId(), name, ...key, lastUsedAt: null, createdAt: now, updatedAt: now };
}

export function createApiKeysService(repository: ApiKeysRepository) {
  return {
    async list(): Promise<ApiKey[]> {
      return (await repository.list()).map(toApiKey);
    },

    /** Creates a key and returns it; afterwards only its hash exists. */
    async create({ name }: ApiKeyInput): Promise<NewApiKey> {
      const { key, hash, prefix } = generateApiKey();
      const document = newDocument(name, { hash, prefix });
      try {
        await repository.insert(document);
      } catch (error) {
        if (
          error instanceof MongoServerError &&
          error.code === DUPLICATE_KEY &&
          error.message.includes(NAME_INDEX)
        ) {
          throw ApiKeyError("api_key_name_taken", {
            cause: error,
            issues: [{ path: "name", code: "api_key_name_taken" }],
          });
        }
        throw error;
      }
      return { apiKey: toApiKey(document), key };
    },

    /** Sets a known key under a name, as the e2e API does with `E2E_API_KEY` at every start. */
    async ensure(name: string, key: string): Promise<void> {
      await repository.replaceByName(
        newDocument(name, { hash: hashApiKey(key), prefix: prefixOf(key) }),
      );
    },

    /** Deletes a key, which stops working with the next request. */
    async revoke(id: string): Promise<ApiKey> {
      const document = ObjectId.isValid(id) ? await repository.delete(new ObjectId(id)) : null;
      if (!document) throw ApiKeyError("api_key_not_found");
      return toApiKey(document);
    },

    /** The key a request came with, or `api_key_invalid`. */
    async authenticate(key: unknown): Promise<ApiKeyDocument> {
      const document = looksLikeApiKey(key) ? await repository.findByHash(hashApiKey(key)) : null;
      if (!document) throw ApiKeyError("api_key_invalid");
      return document;
    },

    /** Notes that a key was used, at most every few minutes. */
    async touch({ _id, lastUsedAt }: ApiKeyDocument): Promise<void> {
      const now = new Date();
      if (lastUsedAt && now.getTime() - lastUsedAt.getTime() < LAST_USED_INTERVAL_MS) return;
      await repository.setLastUsed(_id, now);
    },
  };
}

export type ApiKeysService = ReturnType<typeof createApiKeysService>;
