import type { Language } from "@jg/content";

/** The few words the renderers say themselves, mostly to screen readers. */
export const LABELS = {
  de: {
    anchor: "Link zu diesem Abschnitt",
    enlarge: (number: number) => `Bild ${number} vergrößern`,
    previous: "Vorherige Bilder",
    next: "Weitere Bilder",
    newTab: "öffnet in einem neuen Tab",
  },
  en: {
    anchor: "Link to this section",
    enlarge: (number: number) => `Enlarge image ${number}`,
    previous: "Previous images",
    next: "More images",
    newTab: "opens in a new tab",
  },
} satisfies Record<Language, unknown>;
