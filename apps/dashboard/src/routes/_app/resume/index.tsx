import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ListOrdered, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { LinkList } from "@/components/content/link-list.tsx";
import { LoadError, SkeletonRows } from "@/components/content/list-states.tsx";
import { Page } from "@/components/page.tsx";
import { KIND_ICONS, useResumeEntryText } from "@/components/resume/resume-kinds.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { selectData } from "@/lib/api/client.ts";
import { listResumeEntriesOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ResumeEntry } from "@/lib/api/internal/types.gen.ts";

export const Route = createFileRoute("/_app/resume/")({ component: ResumePage });

/**
 * Every resume entry, in the groups of the website's two timelines (design system:
 * PageResumeEntries). The API sorts them, the newest first, so there is nothing to move.
 */
function ResumePage() {
  const { t } = useTranslation();
  const entries = useQuery({ ...listResumeEntriesOptions(), select: selectData });
  const createButton = (
    <Link to="/resume/new" className={cn(buttonVariants(), "h-control-touch md:h-control")}>
      <Plus aria-hidden />
      {t("resume.create")}
    </Link>
  );
  const hobbies = entries.data?.filter(({ kind }) => kind === "hobby") ?? [];
  const others = entries.data?.filter(({ kind }) => kind !== "hobby") ?? [];

  return (
    <Page title={t("nav.cv")} actions={entries.data?.length ? createButton : undefined}>
      {entries.data ? (
        entries.data.length > 0 ? (
          <>
            <Group title={t("resume.groups.main")} entries={others} />
            <Group title={t("resume.groups.hobby")} entries={hobbies} />
          </>
        ) : (
          <EmptyState
            icon={<ListOrdered />}
            title={t("resume.emptyTitle")}
            text={t("resume.emptyText")}
            action={createButton}
          />
        )
      ) : entries.isError ? (
        <LoadError
          title={t("resume.loadError")}
          text={t("modules.nothingLost")}
          onRetry={() => void entries.refetch()}
        />
      ) : (
        <SkeletonRows />
      )}
    </Page>
  );
}

function Group({ title, entries }: { title: string; entries: ResumeEntry[] }) {
  const textOf = useResumeEntryText();
  if (entries.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center justify-between gap-2 font-medium text-muted-foreground">
        <span>{title}</span>
        <span>{entries.length}</span>
      </h2>
      <LinkList
        items={entries.map((entry) => {
          const Icon = KIND_ICONS[entry.kind];
          const { name, text } = textOf(entry);
          return {
            key: entry.id,
            link: { to: "/resume/$id", params: { id: entry.id } },
            icon: entry.logo ? (
              <img src={entry.logo.variants[0]?.url ?? entry.logo.url} alt="" />
            ) : (
              <Icon />
            ),
            title: name,
            text,
          };
        })}
      />
    </section>
  );
}
