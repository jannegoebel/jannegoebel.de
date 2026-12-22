import { createFileRoute, redirect } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AuthHead, AuthPage } from "@/components/auth/auth-page.tsx";
import { setupIsOpen } from "@/lib/auth/session.ts";

/** The first setup of a fresh installation; closed for good once the User exists. */
export const Route = createFileRoute("/setup")({
  beforeLoad: async ({ context }) => {
    if (!(await setupIsOpen(context.queryClient))) throw redirect({ to: "/sign-in" });
  },
  component: SetupPage,
});

// The two steps follow in D2; until then the page says what is to come.
function SetupPage() {
  const { t } = useTranslation();
  return (
    <AuthPage>
      <AuthHead title={t("auth.setup.title")} text={t("auth.setup.text")} />
    </AuthPage>
  );
}
