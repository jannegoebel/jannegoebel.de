import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Page } from "@/components/page.tsx";
import { useQuery } from "@tanstack/react-query";
import { SecondFactorHint } from "@/components/account/second-factor-hint.tsx";
import { getMeOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { SystemStatusCard } from "@/components/system/system-status-card.tsx";

export const Route = createFileRoute("/_app/")({ component: Overview });

// Until the real overview: a hint while the second factor is off, and the state of the system.
function Overview() {
  const { t } = useTranslation();
  const me = useQuery({ ...getMeOptions(), select: (result) => result.data });
  return (
    <Page title={t("overview.title")}>
      {me.data && !me.data.secondFactor && <SecondFactorHint />}
      <SystemStatusCard />
    </Page>
  );
}
