import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Page } from "@/components/page.tsx";
import { useQuery } from "@tanstack/react-query";
import { SecondFactorHint } from "@/components/account/second-factor-hint.tsx";
import { getMeOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { SystemStatusCard } from "@/components/system/system-status-card.tsx";
import { UnpublishedHint } from "@/components/legal-pages/unpublished-hint.tsx";
import { useCollections } from "@/lib/content/use-collections.ts";
import { NoCollections } from "@/components/collections/no-collections.tsx";

export const Route = createFileRoute("/_app/")({ component: Overview });

// Until the real overview: hints while the second factor is off or the website lacks a legal text,
// where to start without collections, and the state of the system.
function Overview() {
  const { t } = useTranslation();
  const me = useQuery({ ...getMeOptions(), select: (result) => result.data });
  const collections = useCollections();
  return (
    <Page title={t("overview.title")}>
      {me.data && !me.data.secondFactor && <SecondFactorHint />}
      <UnpublishedHint link />
      {collections.data?.length === 0 && <NoCollections />}
      <SystemStatusCard />
    </Page>
  );
}
