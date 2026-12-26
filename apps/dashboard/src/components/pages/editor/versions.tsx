import { History } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import type { Page, VersionSummary } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { type PageState, PageStateBadge } from "../page-state-badge.tsx";
import { failureOf, type useVersion, useVersions } from "./use-versions.ts";

/**
 * The versions of a page (design system: VersionHistory): the draft first, to come back to it, then
 * the last 20 publications with what changed in each. The chosen one shows in the preview.
 */
export function VersionList({
  page,
  state,
  chosen,
  onChoose,
}: {
  page: Page;
  /** As the bar shows it, with what is not saved yet. */
  state: PageState;
  /** The version that shows, or null for the draft. */
  chosen: string | null;
  onChoose: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { dateTime, recent } = useDateFormat();
  const versions = useVersions(page.id);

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
      <p className="text-muted-foreground">{t("pages.versions.text")}</p>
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
            title={dateTime(version.at)}
            text={<Summary version={version} />}
            badge={page.published?.at === version.at && <PageStateBadge state="published" />}
            current={chosen === version.id}
            onClick={() => onChoose(version.id)}
          />
        ))}
      </ul>
    </>
  );
}

function VersionRow({
  title,
  text,
  badge,
  current,
  onClick,
}: {
  title: string;
  text: ReactNode;
  badge?: ReactNode;
  current: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-current={current || undefined}
        onClick={onClick}
        className={cn(
          "flex min-h-12 w-full items-center justify-between gap-2 border border-border bg-card px-3 py-2 text-left outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring",
          current && "border-primary ring-1 ring-primary focus-visible:ring-2",
        )}
      >
        <span className="flex min-w-0 flex-col">
          <span className="font-medium">{title}</span>
          <span className="text-muted-foreground">{text}</span>
        </span>
        {badge}
      </button>
    </li>
  );
}

/** "6 Blocks · Titel, Blocks": how much it has, and what differs from the version before. */
function Summary({ version: { blocks, changes, number } }: { version: VersionSummary }) {
  const { t } = useTranslation();
  const parts = [t("pages.versions.blocks", { count: blocks })];
  if (changes === null) {
    // The oldest one kept is the first only until the 21st.
    if (number === 1) parts.push(t("pages.versions.first"));
  } else if (changes.length === 0) {
    parts.push(t("pages.versions.unchanged"));
  } else {
    parts.push(changes.map((change) => t(`pages.versions.changes.${change}`)).join(", "));
  }
  return parts.join(" · ");
}

/** Above the preview while it shows a version: which one, and the two ways on. */
export function VersionStrip({
  version,
  busy,
  onRestore,
  onBack,
}: {
  version: ReturnType<typeof useVersion>;
  busy: boolean;
  onRestore: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { dateTime } = useDateFormat();
  const { data } = version;
  const failure = failureOf(version);
  return (
    <div
      data-slot="version-strip"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-card px-3 py-2 ring-1 ring-card-ring"
    >
      <p
        role="status"
        className={cn(
          "flex flex-[1_1_14rem] items-center gap-2 font-medium",
          failure && "text-destructive",
        )}
      >
        <History aria-hidden className="size-4 shrink-0" />
        {failure && translateError(failure)}
        {data && t("pages.versions.viewing", { date: dateTime(data.at) })}
      </p>
      <div className="flex flex-wrap gap-2">
        {!failure && (
          <Button
            variant="outline"
            size="sm"
            className="h-control-touch md:h-control-sm"
            disabled={!data || busy}
            onClick={onRestore}
          >
            {t("pages.versions.restore")}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="h-control-touch md:h-control-sm"
          onClick={onBack}
        >
          {t("pages.versions.back")}
        </Button>
      </div>
    </div>
  );
}
