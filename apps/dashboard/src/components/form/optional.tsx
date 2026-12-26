import { useTranslation } from "react-i18next";

/** Beside the label of a field that may stay empty; fields without it are required. */
export function Optional() {
  const { t } = useTranslation();
  return <span className="font-normal text-muted-foreground">{t("form.optional")}</span>;
}
