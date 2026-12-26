import type { UseQueryResult } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { failureOf } from "@/components/pages/editor/use-versions.ts";
import { VersionRow } from "@/components/pages/editor/versions.tsx";
import { type PageState, PageStateBadge } from "@/components/pages/page-state-badge.tsx";
import type { LegalPage, LegalVersionSummary } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/**
 * The versions of a legal text (design system: PageLegalVersions): the draft first, then every
 * publication there ever was, by the day it is as of.
 */
export function LegalVersionList({
  versions,
  page,
  state,
  chosen,
  onChoose,
}: {
  versions: UseQueryResult<LegalVersionSummary[], unknown>;
  page: LegalPage;
  /** As the bar shows it, with what is not saved yet. */
  state: PageState;
  /** The version that shows, or null for the draft. */
  chosen: string | null;
  onChoose: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { day, dateTime, recent } = useDateFormat();

  const failure = failureOf(versions);
  if (failure) return <FormError message={translateError(failure)} />;
  if (!versions.data) return <Skeleton className="h-48 w-full" />;
  if (versions.data.length === 0) {
    return (
      <EmptyState
        icon={<History />}
        title={t("pages.versions.emptyTitle")}
        text={t("pages.versions.emptyText")}
      />
    );
  }
  const time = recent(page.updatedAt);
  return (
    <>
      <p className="text-muted-foreground">{t("legalPages.versionsText")}</p>
      <ul aria-label={t("pages.versions.title")} className="flex flex-col gap-1">
        <VersionRow
          title={t("pages.versions.draft")}
          text={t(
            state === "published" ? "pages.versions.draftSame" : "pages.versions.draftUnpublished",
            { time },
          )}
          current={chosen === null}
          onClick={() => onChoose(null)}
        />
        {versions.data.map((version) => (
          <VersionRow
            key={version.id}
            title={t("legalPages.asOf", { date: day(version.effectiveDate) })}
            text={[
              t("legalPages.publishedAt", { date: dateTime(version.at) }),
              version.number === 1 && t("pages.versions.first"),
            ]
              .filter(Boolean)
              .join(" · ")}
            badge={page.published?.id === version.id && <PageStateBadge state="published" />}
            current={chosen === version.id}
            onClick={() => onChoose(version.id)}
          />
        ))}
      </ul>
    </>
  );
}
