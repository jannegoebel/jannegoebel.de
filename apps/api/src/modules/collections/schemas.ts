import {
  CollectionKeySchema,
  type Language,
  type ListSettings,
  ListSettingsSchema,
  type Localized,
  localizedMarkdown,
  type PropertyDefinition,
  PropertyDefinitionSchema,
  SlugSchema,
} from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";

export const COLLECTION_TYPES = ["singleton", "multiton"] as const;
export type CollectionType = (typeof COLLECTION_TYPES)[number];

const CollectionTypeSchema = z.enum(COLLECTION_TYPES).meta({ id: "CollectionType" });

/** Settings apply at once, so labels and slugs need both languages. */
const LabelSchema = z
  .object({ de: z.string().trim().min(1).max(60), en: z.string().trim().min(1).max(60) })
  .meta({ id: "CollectionLabel", description: "The entry of the navigation" });

const SlugsSchema = z
  .object({ de: SlugSchema, en: SlugSchema })
  .meta({ id: "CollectionSlug", description: "The first path segment, per language" });

/** Markdown in both languages or neither; checked by the service, which names the field. */
const DescriptionSchema = localizedMarkdown();

const PropertySchema = PropertyDefinitionSchema.meta({ id: "PropertyDefinition" });
const ListSettingsRefSchema = ListSettingsSchema.meta({ id: "ListSettings" });

export const NewCollectionSchema = z
  .strictObject({
    type: CollectionTypeSchema,
    label: LabelSchema,
    slug: SlugsSchema,
    key: CollectionKeySchema.optional().meta({
      description: "Unchangeable; made from the German label when left out",
    }),
  })
  .meta({ id: "NewCollection" });
export type NewCollection = z.infer<typeof NewCollectionSchema>;

/** The general settings; key and type cannot change, so they are not here. */
export const CollectionChangesSchema = z
  .strictObject({
    label: LabelSchema.optional(),
    slug: SlugsSchema.optional(),
    visible: z.boolean().optional(),
    description: DescriptionSchema.optional().meta({ description: "Multitons only" }),
  })
  .meta({ id: "CollectionChanges" });
export type CollectionChanges = z.infer<typeof CollectionChangesSchema>;

export const PropertiesInputSchema = z
  .strictObject({ properties: z.array(PropertySchema) })
  .meta({ id: "CollectionProperties" });

export const ListSettingsInputSchema = z
  .strictObject({ listSettings: ListSettingsRefSchema })
  .meta({ id: "CollectionListSettings" });

export const CollectionParamsSchema = z.object({ id: z.string() });
export const PreviousSlugParamsSchema = z.object({ id: z.string(), entryId: z.string() });

const PreviousSlugSchema = z
  .object({
    id: z.string(),
    language: z.enum(["de", "en"]),
    slug: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "PreviousSlug", description: "An old address that answers with 301" });

export const CollectionSchema = z
  .object({
    id: z.string(),
    key: z.string(),
    type: CollectionTypeSchema,
    label: z.object({ de: z.string(), en: z.string() }),
    slug: z.object({ de: z.string(), en: z.string() }),
    visible: z.boolean(),
    /** Null for singletons. */
    description: z.object({ de: z.string(), en: z.string() }).nullable(),
    properties: z.array(PropertySchema),
    listSettings: ListSettingsRefSchema.nullable(),
    /** The page of a singleton; null for multitons. */
    pageId: z.string().nullable(),
    subpageCount: z.int(),
    previousSlugs: z.array(PreviousSlugSchema),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Collection" });
export type Collection = z.infer<typeof CollectionSchema>;

export type CollectionDocument = {
  _id: ObjectId;
  key: string;
  type: CollectionType;
  label: Localized<string>;
  slug: Localized<string>;
  visible: boolean;
  /** Multitons only. */
  description: Localized<string> | null;
  properties: PropertyDefinition[];
  listSettings: ListSettings | null;
  createdAt: Date;
  updatedAt: Date;
};

/** The reference of the images in a multiton's description, as `uploads.sync` takes it. */
export const collectionRef = (id: ObjectId) => `collection:${id.toHexString()}`;

export const SLUG_INDEX: Record<Language, string> = { de: "slug_de_unique", en: "slug_en_unique" };
export const KEY_INDEX = "key_unique";
