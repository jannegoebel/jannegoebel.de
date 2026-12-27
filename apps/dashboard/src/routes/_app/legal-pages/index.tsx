import { MODULES } from "@jg/content/plain";
import { createFileRoute } from "@tanstack/react-router";
import { Scale } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LinkList } from "@/components/content/link-list.tsx";
import { LoadError, SkeletonRows } from "@/components/content/list-states.tsx";
import { UnpublishedHint } from "@/components/legal-pages/unpublished-hint.tsx";
import { useLegalPages } from "@/components/legal-pages/use-legal-pages.ts";
import { Page } from "@/components/page.tsx";
import { PageStateBadge } from "@/components/pages/page-state-badge.tsx";
import { useDateFormat } from "@/lib/format/date.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";

export const Route = createFileRoute("/_app/legal-pages/")({ component: LegalPagesPage });

/** Imprint and privacy policy: always these two (design system: PageLegalPages). */
function LegalPagesPage() {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { day } = useDateFormat();
  const pages = useLegalPages();
  return (
    <Page title={t("nav.legal")}>
      <UnpublishedHint />
      {pages.data ? (
        <LinkList
          items={pages.data.map(({ key, state, effectiveDate }) => ({
            key,
            link: { to: "/legal-pages/$key", params: { key } },
            icon: <Scale />,
            title: localized(MODULES[key].label),
            text: effectiveDate
              ? t("legalPages.asOf", { date: day(effectiveDate) })
              : t("legalPages.never"),
            badge: <PageStateBadge state={state} />,
          }))}
        />
      ) : pages.isError ? (
        <LoadError
          title={t("legalPages.loadError")}
          text={t("modules.nothingLost")}
          onRetry={() => void pages.refetch()}
        />
      ) : (
        <SkeletonRows />
      )}
    </Page>
  );
}
