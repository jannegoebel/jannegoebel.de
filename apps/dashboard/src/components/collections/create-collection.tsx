import { lazy, type ReactNode, Suspense, useState } from "react";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { CreateCollection } from "./create-collection-context.ts";

// Loaded on the first click: the shell should not carry a dialog it rarely opens.
const CreateCollectionDialog = lazy(async () => ({
  default: (await import("./create-collection-dialog.tsx")).CreateCollectionDialog,
}));

/** "Create collection" from the sidebar, the contents and the overview: one dialog for all. */
export function CreateCollectionProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <CreateCollection value={() => setOpen(true)}>
      {children}
      {/* A fresh form every time it opens. */}
      {open && (
        <Suspense>
          <EditLanguageProvider>
            <CreateCollectionDialog onClose={() => setOpen(false)} />
          </EditLanguageProvider>
        </Suspense>
      )}
    </CreateCollection>
  );
}
