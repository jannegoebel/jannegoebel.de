import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Earth, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { LinkList } from "@/components/content/link-list.tsx";
import { LoadError, SkeletonRows } from "@/components/content/list-states.tsx";
import { Page } from "@/components/page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { selectData } from "@/lib/api/client.ts";
import { listLandmarksOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";

export const Route = createFileRoute("/_app/jannegram/")({ component: JannegramPage });

/**
 * Every landmark, each with its first image (design system: PageLandmarks). The API sorts them,
 * the newest first and those without a date last, so there is nothing to move.
 */
function JannegramPage() {
  const { t } = useTranslation();
  const localized = useLocalized();
  const format = useDateFormat();
  const landmarks = useQuery({ ...listLandmarksOptions(), select: selectData });
  const createButton = (
    <Link to="/jannegram/new" className={cn(buttonVariants(), "h-control-touch md:h-control")}>
      <Plus aria-hidden />
      {t("jannegram.create")}
    </Link>
  );

  return (
    <Page title={t("nav.jannegram")} actions={landmarks.data?.length ? createButton : undefined}>
      {landmarks.data ? (
        landmarks.data.length > 0 ? (
          <LinkList
            items={landmarks.data.map(({ id, name, date, images }) => {
              const image = images[0]?.image;
              const count = t("jannegram.imageCount", { count: images.length });
              return {
                key: id,
                link: { to: "/jannegram/$id", params: { id } },
                photo: true,
                icon: image ? (
                  <img
                    src={image.variants[0]?.url ?? image.url}
                    alt=""
                    loading="lazy"
                    style={{ backgroundColor: image.color ?? undefined }}
                  />
                ) : (
                  <Earth />
                ),
                title: localized(name),
                text: date ? `${format.day(date)} · ${count}` : count,
              };
            })}
          />
        ) : (
          <EmptyState icon={<Earth />} title={t("jannegram.emptyTitle")} action={createButton} />
        )
      ) : landmarks.isError ? (
        <LoadError
          title={t("jannegram.loadError")}
          text={t("modules.nothingLost")}
          onRetry={() => void landmarks.refetch()}
        />
      ) : (
        <SkeletonRows />
      )}
    </Page>
  );
}
