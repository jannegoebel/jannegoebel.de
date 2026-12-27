import { useTranslation } from "react-i18next";
import type { Location } from "@/lib/api/internal/types.gen.ts";

/** A `Location` in words, with the country in the language of the page. */
export function usePlaceText() {
  const { i18n } = useTranslation();
  const countries = new Intl.DisplayNames([i18n.resolvedLanguage === "en" ? "en" : "de"], {
    type: "region",
  });
  const country = ({ countryCode }: Location) => countryCode && countries.of(countryCode);
  const joined = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");
  return {
    /** "Ort, Land". */
    title: (location: Location) => joined(location.label, country(location)),
    /** Street, postcode with city, and country, as far as they are known. */
    address: (location: Location) =>
      joined(
        location.street,
        [location.postcode, location.city].filter(Boolean).join(" "),
        country(location),
      ),
    /** "52.52000, 13.40500", about a metre exact. */
    coordinates: ({ coordinates: { latitude, longitude } }: Location) =>
      `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
  };
}
