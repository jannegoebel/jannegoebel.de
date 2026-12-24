import { CircleAlert, CircleCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";

export type PageState = "draft" | "published" | "changed";

/** Draft, Published or Changed: always a word with the colour, never the colour alone. */
export function PageStateBadge({ state }: { state: PageState }) {
  const { t } = useTranslation();
  if (state === "published") {
    return (
      <Badge variant="success">
        <CircleCheck aria-hidden />
        {t("pages.states.published")}
      </Badge>
    );
  }
  if (state === "changed") {
    return (
      <Badge variant="warning">
        <CircleAlert aria-hidden />
        {t("pages.states.changed")}
      </Badge>
    );
  }
  return <Badge variant="draft">{t("pages.states.draft")}</Badge>;
}
