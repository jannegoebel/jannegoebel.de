import { FolderOpen, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { useCreateCollection } from "./create-collection-context.ts";

/** Also on the overview: nothing to edit yet, and the way to start. */
export function NoCollections() {
  const { t } = useTranslation();
  const create = useCreateCollection();
  return (
    <EmptyState
      icon={<FolderOpen />}
      title={t("collections.emptyTitle")}
      text={t("collections.emptyText")}
      action={
        <Button className="h-control-touch md:h-control" onClick={create}>
          <Plus aria-hidden />
          {t("collections.create")}
        </Button>
      }
    />
  );
}
