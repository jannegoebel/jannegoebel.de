import { createFileRoute, Link } from "@tanstack/react-router";
import { ClockAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, BackToSignIn, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { type LinkKind, linkKind } from "@/lib/auth/links.ts";

export const Route = createFileRoute("/link-expired")({
  validateSearch: (search): { for: LinkKind } => ({ for: linkKind(search.for) ?? "magic" }),
  component: LinkExpiredPage,
});

/** For every link from a mail that expired, was used or is incomplete. */
function LinkExpiredPage() {
  const { t } = useTranslation();
  const { for: kind } = Route.useSearch();
  return (
    <AuthPage>
      <AuthHead
        icon={ClockAlert}
        tone="warning"
        title={t("auth.linkExpired.title")}
        text={t("auth.linkExpired.text")}
      />
      {/* To the form the link came from. */}
      <Link to="/request-link" search={{ for: kind }} className={cn(buttonVariants(), MAIN_ACTION)}>
        {t("auth.linkExpired.submit")}
      </Link>
      <BackToSignIn />
    </AuthPage>
  );
}
