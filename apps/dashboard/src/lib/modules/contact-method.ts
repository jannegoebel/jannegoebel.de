import type { Localized } from "@jg/content/plain";
import type { ContactMethod, ContactMethodFieldsInput, Icon } from "../api/internal/types.gen.ts";
import type { SaveProblem } from "../content/autosave.ts";
import { isDomain, isLink, localizedProblems } from "./problems.ts";

export type ContactType = ContactMethod["type"];
export const CONTACT_TYPES: readonly ContactType[] = ["link", "email", "phone"];

/** A contact method as the form holds it: mail addresses and numbers without `mailto:`, `tel:`. */
export type ContactForm = {
  type: ContactType;
  address: string;
  label: Localized<string>;
  /** The one chosen by hand; until then the form shows the suggested one. */
  icon: Icon | null;
};

const PREFIXES: Record<ContactType, string> = { link: "", email: "mailto:", phone: "tel:" };

/** `mailto:info@example.com` as people read it. */
export const addressOf = ({ type, url }: Pick<ContactMethod, "type" | "url">): string =>
  url.slice(PREFIXES[type].length);

export function contactForm(method: ContactMethod | null): ContactForm {
  return {
    type: method?.type ?? "link",
    address: method ? addressOf(method) : "",
    label: method?.label ?? { de: "", en: "" },
    icon: method?.icon ?? null,
  };
}

/** What was typed as the API stores it. A pasted prefix and the usual separators do no harm. */
export function contactUrl(type: ContactType, address: string): string {
  const text = address.trim();
  if (type === "link") return text;
  const prefix = PREFIXES[type];
  const bare = text.toLowerCase().startsWith(prefix) ? text.slice(prefix.length).trim() : text;
  if (type === "email") return prefix + bare;
  // "0049 …" and "(+49) …" are "+49 …", which works from every country.
  const number = bare.replace(/^\(?(?:\+|00)/, "+");
  // "+49 (0)30 …": the zero in brackets is only dialled without the country code.
  const dialled = number.startsWith("+") ? number.replace("(0)", "") : number;
  return prefix + dialled.replace(/[\s()/.-]/g, "");
}

function isAddress(type: ContactType, url: string): boolean {
  if (type === "link") return isLink(url, ["https:"]);
  const bare = url.slice(PREFIXES[type].length);
  if (type === "phone") return /^\+?\d{3,15}$/.test(bare);
  const [name, domain, ...rest] = bare.split("@");
  return rest.length === 0 && /^[\w.+-]+$/.test(name!) && isDomain(domain ?? "");
}

/** What the API would refuse, by its paths and in the order of the form. */
export function contactProblems(form: ContactForm, icon: Icon | null): SaveProblem[] {
  const address = form.address.trim();
  return [
    ...(address
      ? isAddress(form.type, contactUrl(form.type, address))
        ? []
        : [{ path: "url", code: "url_invalid" }]
      : [{ path: "url", code: "required" }]),
    ...localizedProblems("label", form.label, true),
    ...(icon ? [] : [{ path: "icon", code: "icon_missing" }]),
  ];
}

export function contactInput(form: ContactForm, icon: Icon): ContactMethodFieldsInput {
  return {
    type: form.type,
    url: contactUrl(form.type, form.address),
    label: { de: form.label.de.trim(), en: form.label.en.trim() },
    icon: { set: icon.set, name: icon.name },
  };
}

const TYPE_ICONS: Record<ContactType, string> = { link: "globe", email: "mail", phone: "phone" };

/**
 * The icon to start with, from those shown without a search: the sign of the type, and for a link
 * the brand its domain names, e.g. `github` for `https://github.com/…`.
 */
export function suggestedIcon(
  { type, address }: Pick<ContactForm, "type" | "address">,
  icons: Icon[],
): Icon | null {
  const sign = icons.find(({ set, name }) => set === "lucide" && name === TYPE_ICONS[type]) ?? null;
  if (type !== "link") return sign;
  const names = URL.parse(address.trim())?.hostname.split(".").slice(0, -1) ?? [];
  return icons.find(({ set, name }) => set !== "lucide" && names.includes(name)) ?? sign;
}
