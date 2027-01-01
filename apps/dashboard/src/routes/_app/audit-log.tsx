import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { AuditEvents } from "@/components/audit-log/audit-events.tsx";
import { type AuditFilter, AuditFilters } from "@/components/audit-log/audit-filters.tsx";
import { isAuditEventType, isAuditOutcome } from "@/components/audit-log/event-text.ts";
import { FormError } from "@/components/form/form-error.tsx";
import { Page } from "@/components/page.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { selectPages } from "@/lib/api/client.ts";
import { listAuditEventsInfiniteOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ListAuditEventsResponse } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/_app/audit-log")({
  // The filter lives in the address, so an alert can link to the matching entries.
  validateSearch: (search): AuditFilter => ({
    ...(isAuditEventType(search.type) && { type: search.type }),
    ...(isAuditOutcome(search.outcome) && { outcome: search.outcome }),
  }),
  component: AuditLogPage,
});

/** Security events, newest first, 50 at a time. Read only: nothing to change or delete. */
function AuditLogPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const filter = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const filtered = Boolean(filter.type || filter.outcome);

  const pages = useInfiniteQuery({
    ...listAuditEventsInfiniteOptions({ query: filter }),
    // The first page has no `before`; the next ones start after the last event shown.
    initialPageParam: { query: {} },
    getNextPageParam: (last) => last.data.next ?? undefined,
    select: selectPages<ListAuditEventsResponse>,
  });
  const events = pages.data?.flatMap((page) => page.events) ?? [];

  return (
    <Page title={t("auditLog.title")} width="wide">
      <p className="text-muted-foreground">{t("auditLog.description")}</p>
      <AuditFilters
        filter={filter}
        onChange={(next) => void navigate({ search: next, replace: true })}
      />
      <FormError message={pages.isError ? translateError(errorCode(pages.error)) : null} />
      {pages.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : events.length > 0 ? (
        <AuditEvents events={events} />
      ) : (
        !pages.isError && (
          <p className="text-muted-foreground">
            {filtered ? t("auditLog.emptyFiltered") : t("auditLog.empty")}{" "}
            {filtered && (
              <Link to="/audit-log" search={{}} className="text-primary-ink underline">
                {t("auditLog.resetFilter")}
              </Link>
            )}
          </p>
        )
      )}
      {pages.hasNextPage && (
        <Button
          variant="outline"
          className="h-control-touch self-center md:h-control"
          disabled={pages.isFetchingNextPage}
          onClick={() => void pages.fetchNextPage()}
        >
          {t("auditLog.loadMore")}
        </Button>
      )}
    </Page>
  );
}
