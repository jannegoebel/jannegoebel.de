import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { AppShell } from "@/components/shell/app-shell.tsx";
import { getMeOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { requireUser } from "@/lib/auth/session.ts";
import { i18n } from "@/lib/i18n/i18n.ts";

/** Every page of the app: only for the signed-in User, inside the shell. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const me = await requireUser(context.queryClient, location.href);
    // Before the first paint, so the page does not show in the browser's language first.
    if (i18n.resolvedLanguage !== me.language) await i18n.changeLanguage(me.language);
    return { me };
  },
  component: AppLayout,
});

function AppLayout() {
  useUserLanguage();
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

/** Signed in, the User's language replaces the browser's, here as in the mails. */
function useUserLanguage() {
  const { i18n } = useTranslation();
  const me = useQuery({ ...getMeOptions(), select: (result) => result.data });
  const language = me.data?.language;
  useEffect(() => {
    if (language && i18n.resolvedLanguage !== language) void i18n.changeLanguage(language);
  }, [language, i18n]);
}
