import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, PanelLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LinkList } from "@/components/content/link-list.tsx";
import { Page } from "@/components/page.tsx";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

/** The settings area of the bottom bar; on wide screens the sidebar lists the same pages. */
function SettingsPage() {
  const { t } = useTranslation();
  return (
    <Page title={t("nav.settings")}>
      <LinkList
        items={[
          {
            key: "navigation",
            link: { to: "/navigation" },
            icon: <PanelLeft />,
            title: t("nav.navigation"),
            text: t("navigation.summary"),
          },
          {
            key: "api-keys",
            link: { to: "/api-keys" },
            icon: <KeyRound />,
            title: t("nav.apiKeys"),
            text: t("apiKeys.summary"),
          },
        ]}
      />
    </Page>
  );
}
