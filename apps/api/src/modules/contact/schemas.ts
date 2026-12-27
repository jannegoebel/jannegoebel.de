import type { Localized } from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { IconRefSchema, IconSchema, PublicIconSchema, type IconRef } from "../icons/schemas.ts";

export const CONTACT_METHOD_TYPES = ["link", "email", "phone"] as const;
export type ContactMethodType = (typeof CONTACT_METHOD_TYPES)[number];
const TypeSchema = z.enum(CONTACT_METHOD_TYPES);

/** The address each type takes. Nothing else becomes a link, above all no `javascript:`. */
const ADDRESSES: Record<ContactMethodType, z.ZodType> = {
  link: z.url({ protocol: /^https$/, hostname: z.regexes.domain }),
  // Only the address: no subject or further recipients.
  email: z
    .string()
    .startsWith("mailto:")
    .refine((url) => z.email().safeParse(url.slice("mailto:".length)).success),
  phone: z.string().regex(/^tel:\+?\d{3,15}$/),
};

/** Shown in place of an icon its set no longer has, e.g. a brand that an update dropped. */
export const FALLBACK_ICONS: Record<ContactMethodType, IconRef> = {
  link: { set: "lucide", name: "globe" },
  email: { set: "lucide", name: "mail" },
  phone: { set: "lucide", name: "phone" },
};

const LabelTextSchema = z.string().trim().min(1, "required").max(60);

/** Contact methods have no draft: whatever is saved shows at once. */
export const ContactMethodInputSchema = z
  .strictObject({
    type: TypeSchema,
    label: z.strictObject({ de: LabelTextSchema, en: LabelTextSchema }).meta({
      description: "The name of the icon, which stands alone on the website",
    }),
    url: z
      .string()
      .trim()
      .max(2000)
      .meta({ description: "`https://…`, `mailto:` with an address or `tel:` with a number" }),
    icon: IconRefSchema,
  })
  .refine(({ type, url }) => ADDRESSES[type].safeParse(url).success, {
    path: ["url"],
    error: "url_invalid",
  })
  .meta({ id: "ContactMethodFields" });
export type ContactMethodInput = z.infer<typeof ContactMethodInputSchema>;

export const ContactMethodOrderSchema = z
  .strictObject({
    contactMethods: z.array(z.string()).meta({ description: "Every contact method, in order" }),
  })
  .meta({ id: "ContactMethodOrder" });

export const ContactMethodParamsSchema = z.object({ id: z.string() });

const shared = {
  type: TypeSchema,
  label: z.object({ de: z.string(), en: z.string() }),
  url: z.string(),
};

export const ContactMethodSchema = z
  .object({
    id: z.string(),
    ...shared,
    icon: IconSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "ContactMethod" });
export type ContactMethod = z.infer<typeof ContactMethodSchema>;

export const PublicContactSchema = z
  .object({
    methods: z
      .array(z.object({ ...shared, icon: PublicIconSchema }))
      .meta({ description: "In their order" }),
  })
  .meta({ id: "PublicContact" });
export type PublicContact = z.infer<typeof PublicContactSchema>;

export type ContactMethodDocument = {
  _id: ObjectId;
  type: ContactMethodType;
  label: Localized<string>;
  url: string;
  icon: IconRef;
  order: number;
  createdAt: Date;
  updatedAt: Date;
};
