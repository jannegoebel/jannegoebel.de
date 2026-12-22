import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";

/** On the overview while the code by email is off; it cannot be closed, only switched on. */
export function SecondFactorHint() {
  const { t } = useTranslation();
  return (
    <Alert variant="warning" className="sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <TriangleAlert aria-hidden />
      <AlertTitle>{t("secondFactorHint.title")}</AlertTitle>
      <AlertDescription>{t("secondFactorHint.text")}</AlertDescription>
      <Link
        to="/account"
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "col-start-2 mt-1 h-control-touch w-fit sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:mt-0 sm:self-center md:h-control-sm",
        )}
      >
        {t("secondFactorHint.action")}
      </Link>
    </Alert>
  );
}
