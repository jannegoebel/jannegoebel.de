import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Page } from "@/components/page.tsx";
import { AppearanceCard } from "@/components/settings/appearance-card.tsx";
import { SystemStatusCard } from "@/components/system/system-status-card.tsx";

export const Route = createFileRoute("/")({ component: Overview });

// Until phase 1 brings sign-in and the real overview: the state of the system.
function Overview() {
  const { t } = useTranslation();
  return (
    <Page title={t("overview.title")}>
      <SystemStatusCard />
      <AppearanceCard />
    </Page>
  );
}
