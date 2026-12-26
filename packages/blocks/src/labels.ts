import type { Language } from "@jg/content";

/** The few words the renderers say themselves, mostly to screen readers. */
export const LABELS = {
  de: {
    anchor: "Link zu diesem Abschnitt",
    enlarge: (number: number) => `Bild ${number} vergrößern`,
    previous: "Vorheriges Bild",
    next: "Nächstes Bild",
    newTab: "öffnet in einem neuen Tab",
    effectiveDate: "Stand",
    notPublished: "beim Veröffentlichen",
  },
  en: {
    anchor: "Link to this section",
    enlarge: (number: number) => `Enlarge image ${number}`,
    previous: "Previous image",
    next: "Next image",
    newTab: "opens in a new tab",
    effectiveDate: "As of",
    notPublished: "when published",
  },
} satisfies Record<Language, unknown>;
