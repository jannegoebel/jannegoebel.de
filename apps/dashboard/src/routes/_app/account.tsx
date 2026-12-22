import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LogOut, ScrollText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { ProfileCard } from "@/components/account/profile-card.tsx";
import { SessionsCard } from "@/components/account/sessions-card.tsx";
import { SignInCard } from "@/components/account/sign-in-card.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { Page } from "@/components/page.tsx";
import { AppearanceCard } from "@/components/settings/appearance-card.tsx";
import { getMeOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { googleError } from "@/lib/auth/auth-errors.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/_app/account")({
  // Back from linking Google, the reason comes as `?error=` if it failed.
  validateSearch: (search): { error?: string } =>
    typeof search.error === "string" ? { error: search.error } : {},
  component: AccountPage,
});

/** Profile, sign-in, sessions and appearance of the one account, as cards one below the other. */
function AccountPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { error } = Route.useSearch();
  const me = useQuery({ ...getMeOptions(), select: (result) => result.data });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const signOut = async () => {
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/sign-in" });
  };

  return (
    <Page
      title={t("account.title")}
      actions={
        <>
          {/* From md the sidebar links the audit log. */}
          <Link
            to="/audit-log"
            className={cn(buttonVariants({ variant: "outline" }), "h-control-touch md:hidden")}
          >
            <ScrollText aria-hidden />
            {t("nav.auditLog")}
          </Link>
          <Button
            variant="outline"
            className="h-control-touch md:h-control"
            onClick={() => void signOut()}
          >
            <LogOut aria-hidden />
            {t("account.signOut")}
          </Button>
        </>
      }
    >
      {error && <FormError message={translateError(googleError(error))} />}
      {me.data && (
        <>
          {/* Keyed, so the form starts from what was saved. */}
          <ProfileCard key={`${me.data.name}-${me.data.language}`} me={me.data} />
          <SignInCard me={me.data} />
        </>
      )}
      <SessionsCard />
      <AppearanceCard />
    </Page>
  );
}
