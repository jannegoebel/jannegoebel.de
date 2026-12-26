import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useUnpublished } from "./use-legal-pages.ts";

/**
 * Says so while a legal text was never published (design system: PageLegalPages). With `link` it
 * leads there, from the overview.
 */
export function UnpublishedHint({ link = false }: { link?: boolean }) {
  const { t } = useTranslation();
  const missing = useUnpublished();
  if (!missing) return null;
  return (
    <Alert variant="warning" className={cn(link && "sm:grid-cols-[auto_minmax(0,1fr)_auto]")}>
      <TriangleAlert aria-hidden />
      <AlertTitle>{t(`legalPages.missing.${missing}`)}</AlertTitle>
      <AlertDescription>{t(`legalPages.missingText.${missing}`)}</AlertDescription>
      {link && (
        <Link
          to="/legal-pages"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "col-start-2 mt-1 h-control-touch w-fit sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:mt-0 sm:self-center md:h-control-sm",
          )}
        >
          {t("legalPages.open")}
        </Link>
      )}
    </Alert>
  );
}
