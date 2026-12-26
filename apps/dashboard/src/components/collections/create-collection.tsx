import { type ComponentType, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { CreateCollection } from "./create-collection-context.ts";

/** "Create collection" from the sidebar, the contents and the overview: one dialog for all. */
export function CreateCollectionProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [Dialog, setDialog] = useState<ComponentType<{ onClose: () => void }> | null>(null);

  // Loaded on the first click: the shell should not carry a dialog it rarely opens. When it does
  // not come, without network or after a deploy, the page around it stays as it is.
  function open() {
    import("./create-collection-dialog.tsx").then(
      ({ CreateCollectionDialog }) => {
        toast.dismiss(FAILED);
        setDialog(() => CreateCollectionDialog);
      },
      () =>
        toast.error(t("onDemand.dialog"), {
          id: FAILED,
          action: { label: t("onDemand.retry"), onClick: open },
        }),
    );
  }

  return (
    <CreateCollection value={open}>
      {children}
      {/* A fresh form every time it opens. */}
      {Dialog && (
        <EditLanguageProvider>
          <Dialog onClose={() => setDialog(null)} />
        </EditLanguageProvider>
      )}
    </CreateCollection>
  );
}

/** One toast, however often it is tried. */
const FAILED = "create-collection-failed";
