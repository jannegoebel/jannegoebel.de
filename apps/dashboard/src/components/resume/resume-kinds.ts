import { Briefcase, GraduationCap, Heart, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ResumeEntry } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";

/** In the order of the form. */
export const RESUME_KINDS: readonly ResumeEntry["kind"][] = ["profession", "education", "hobby"];

export const KIND_ICONS: Record<ResumeEntry["kind"], LucideIcon> = {
  profession: Briefcase,
  education: GraduationCap,
  hobby: Heart,
};

/** An entry as a row shows it. Without a title the organization takes its place. */
export function useResumeEntryText() {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { month } = useDateFormat();
  return ({ title, organization, start, end }: ResumeEntry) => {
    const period = t("resume.period", {
      start: month(start),
      end: end ? month(end) : t("resume.today"),
    });
    return title
      ? { name: localized(title), text: `${organization.name} · ${period}` }
      : { name: organization.name, text: period };
  };
}
