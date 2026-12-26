import { useTranslation } from "react-i18next";

/**
 * Dates and times in the language of the page: "14.12.2026", and for the recent past "Heute, 21:04"
 * or "Gestern, 21:04".
 */
export function useDateFormat() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage === "en" ? "en-GB" : "de-DE";
  const dateOnly = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const dayOnly = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const time = new Intl.DateTimeFormat(locale, { timeStyle: "short" });
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const dayOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

  return {
    date: (iso: string) => dateOnly.format(new Date(iso)),
    /** A day such as `2026-12-20`, the same in every time zone. */
    day: (value: string) => dayOnly.format(new Date(value)),
    /** "21.12.2026, 15:42", for lists where days must line up. */
    dateTime: (iso: string) => dateTime.format(new Date(iso)),
    /** "01.2023" for a month such as `2023-01`. Browsers disagree on the German form. */
    month: (value: string) => {
      const [year, month] = value.split("-");
      return `${month}${locale === "de-DE" ? "." : "/"}${year}`;
    },
    /** Relative for today and yesterday, otherwise date and time. */
    recent: (iso: string) => {
      const date = new Date(iso);
      const days = Math.round((dayOf(new Date()).getTime() - dayOf(date).getTime()) / 86_400_000);
      if (days === 0) return t("time.today", { time: time.format(date) });
      if (days === 1) return t("time.yesterday", { time: time.format(date) });
      return dateTime.format(date);
    },
  };
}
