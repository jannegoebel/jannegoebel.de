import { ResolvedBlockSchema } from "@jg/blocks/schema";
import { LANGUAGES, MODULE_KEYS, PropertyDisplaySchema, SIGNAL_COLORS } from "@jg/content";
import { z } from "zod";
import { PublicImageSchema } from "../../schemas/image.ts";
import { PublicNavigationSchema } from "../navigation/schemas.ts";
import { WebsitePathSchema } from "../preview/schemas.ts";

export const ResolveQuerySchema = z.object({
  path: WebsitePathSchema,
  filter: z
    .string()
    .max(32)
    .optional()
    .meta({ description: "An option of the overview's filter, as `?filter=` of the website" }),
});
export type ResolveQuery = z.infer<typeof ResolveQuerySchema>;

export const ResolveHeadersSchema = z.object({
  "x-preview-token": z
    .string()
    .optional()
    .meta({ description: "Shows drafts, hidden collections and new subpages" }),
});

const LanguageSchema = z.enum(LANGUAGES);

const AlternatesSchema = z
  .object({ de: z.string(), en: z.string() })
  .meta({ id: "PublicAlternates", description: "The same page's path in each language" });

const ResolvedPropertySchema = z
  .object({ id: z.string(), name: z.string(), display: PropertyDisplaySchema })
  .meta({ id: "PublicProperty", description: "A value as the website shows it" });

const ResolvedCollectionSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    path: z.string().meta({ description: "Its overview, or the singleton's page" }),
  })
  .meta({ id: "PublicCollection" });

const ResolvedPageSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    teaser: z.string().nullable(),
    cover: PublicImageSchema.nullable(),
    logo: PublicImageSchema.nullable().meta({
      description: "The card image property's value, beside the title; subpages only",
    }),
    date: z.iso.date().nullable().meta({
      description: "The day it shows: `publishedAt`, else the day of the first publication",
    }),
    modifiedAt: z.iso.datetime().meta({ description: "When it was last published" }),
    properties: z
      .array(ResolvedPropertySchema)
      .meta({ description: "The card properties with a value, for the head of a subpage" }),
    blocks: z.array(ResolvedBlockSchema.meta({ id: "PublicBlock" })),
    seo: z.object({
      title: z.string().meta({ description: "The SEO title, else the title" }),
      description: z
        .string()
        .nullable()
        .meta({ description: "The SEO description, else the teaser" }),
      image: PublicImageSchema.nullable().meta({ description: "The OG image, else the cover" }),
    }),
  })
  .meta({ id: "PublicPage", description: "A page in one language, ready to render" });
export type ResolvedPage = z.infer<typeof ResolvedPageSchema>;

const CardSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    teaser: z.string().nullable(),
    path: z.string(),
    image: PublicImageSchema.nullable().meta({
      description: "The card image property's value, else the cover: what a tile shows",
    }),
    cover: PublicImageSchema.nullable().meta({
      description: "The cover alone: what a strip shows, beside the logo",
    }),
    logo: PublicImageSchema.nullable().meta({
      description: "The card image property's value alone",
    }),
    date: z.iso.date(),
    properties: z.array(ResolvedPropertySchema),
  })
  .meta({ id: "PublicCard", description: "A subpage on a tile or strip of the overview" });
export type Card = z.infer<typeof CardSchema>;

const FilterSchema = z
  .object({
    name: z.string().meta({ description: "The select property's name" }),
    options: z
      .array(z.object({ id: z.string(), label: z.string(), color: z.enum(SIGNAL_COLORS) }))
      .meta({ description: "Only options that published subpages have, in their order" }),
    active: z.string().nullable().meta({
      description: "The option asked for, even one without subpages: then the list is empty",
    }),
  })
  .meta({ id: "PublicFilter", description: "Shown with at least two options" });
export type OverviewFilter = z.infer<typeof FilterSchema>;

const PreviewSchema = z
  .object({ expiresAt: z.iso.datetime() })
  .nullable()
  .meta({ description: "Set in draft mode: until when the token shows drafts" });

const shown = {
  language: LanguageSchema,
  alternates: AlternatesSchema,
  navigation: PublicNavigationSchema,
  preview: PreviewSchema,
};

export const ResolvedSchema = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("singleton"),
      ...shown,
      collection: ResolvedCollectionSchema,
      page: ResolvedPageSchema,
    }),
    z.object({
      kind: z.literal("overview"),
      ...shown,
      collection: ResolvedCollectionSchema.extend({
        description: z.string().nullable().meta({ description: "Safe HTML from Markdown" }),
      }),
      filter: FilterSchema.nullable(),
      subpages: z.array(CardSchema).meta({ description: "Sorted and filtered" }),
    }),
    z.object({
      kind: z.literal("subpage"),
      ...shown,
      collection: ResolvedCollectionSchema,
      page: ResolvedPageSchema,
    }),
    z.object({
      kind: z.literal("module"),
      ...shown,
      module: z.enum(MODULE_KEYS).meta({
        description: "Whose view the website shows; its content has a route of its own",
      }),
    }),
    z.object({
      kind: z.literal("redirect"),
      location: z.string().meta({ description: "Where the page is now; answer with 301" }),
    }),
    z.object({
      kind: z.literal("not_found"),
      language: LanguageSchema,
      navigation: PublicNavigationSchema,
      preview: PreviewSchema,
    }),
  ])
  .meta({ id: "PublicResolved", description: "What the website shows at a path" });
export type Resolved = z.infer<typeof ResolvedSchema>;

export const SitemapSchema = z
  .object({
    entries: z.array(
      z.object({
        alternates: AlternatesSchema,
        lastModifiedAt: z.iso.datetime(),
      }),
    ),
  })
  .meta({ id: "PublicSitemap", description: "Every published page of the collections" });
export type Sitemap = z.infer<typeof SitemapSchema>;
