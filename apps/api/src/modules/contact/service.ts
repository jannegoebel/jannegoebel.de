import { ObjectId } from "mongodb";
import type { Transaction } from "../../infrastructure/transaction.ts";
import type { IconsService } from "../icons/service.ts";
import { ContactError } from "./errors.ts";
import type { ContactRepository } from "./repository.ts";
import {
  type ContactMethod,
  type ContactMethodDocument,
  type ContactMethodInput,
  FALLBACK_ICONS,
  type PublicContact,
} from "./schemas.ts";

export type ContactDependencies = {
  transaction: Transaction;
  methods: ContactRepository;
  icons: Pick<IconsService, "find" | "require">;
};

function parseId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) throw ContactError("contact_method_not_found");
  return new ObjectId(id);
}

export function createContactService({ transaction, methods, icons }: ContactDependencies) {
  async function toMethod(document: ContactMethodDocument): Promise<ContactMethod> {
    const { _id, type, label, url, createdAt, updatedAt } = document;
    // Every set has its fallbacks; a test makes sure of it.
    const icon = (await icons.find(document.icon)) ?? (await icons.find(FALLBACK_ICONS[type]))!;
    return {
      id: _id.toHexString(),
      type,
      label,
      url,
      icon,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    };
  }

  const list = async () => Promise.all((await methods.list()).map(toMethod));

  return {
    list,

    /** A new contact method, after the others. */
    async create(input: ContactMethodInput): Promise<ContactMethod> {
      await icons.require(input.icon, "icon");
      const now = new Date();
      const document = await transaction(async (session) => {
        const last = (await methods.list(session)).at(-1);
        const added: ContactMethodDocument = {
          _id: new ObjectId(),
          ...input,
          order: (last?.order ?? -1) + 1,
          createdAt: now,
          updatedAt: now,
        };
        await methods.insert(added, session);
        return added;
      });
      return toMethod(document);
    },

    async update(id: string, input: ContactMethodInput): Promise<ContactMethod> {
      const _id = parseId(id);
      await icons.require(input.icon, "icon");
      const document = await methods.update(_id, input);
      if (!document) throw ContactError("contact_method_not_found");
      return toMethod(document);
    },

    async delete(id: string): Promise<void> {
      if (!(await methods.delete(parseId(id)))) throw ContactError("contact_method_not_found");
    },

    /** Every contact method in its new order; a list that misses one is out of date. */
    async setOrder(ids: string[]): Promise<ContactMethod[]> {
      await transaction(async (session) => {
        const known = new Map(
          (await methods.list(session)).map(({ _id }) => [_id.toHexString(), _id]),
        );
        const sorted = [...new Set(ids)].flatMap((id) => known.get(id) ?? []);
        if (sorted.length !== ids.length || sorted.length !== known.size) {
          throw ContactError("contact_methods_outdated");
        }
        for (const [order, id] of sorted.entries()) await methods.setOrder(id, order, session);
      });
      return list();
    },

    /** What the website shows. */
    async public(): Promise<PublicContact> {
      return {
        methods: (await list()).map(({ type, label, url, icon: { style, paths } }) => ({
          type,
          label,
          url,
          icon: { style, paths },
        })),
      };
    },
  };
}

export type ContactService = ReturnType<typeof createContactService>;
