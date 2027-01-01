import { createFileRoute } from "@tanstack/react-router";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { LandmarkEditor } from "@/components/jannegram/landmark-editor.tsx";

export const Route = createFileRoute("/_app/jannegram/new")({ component: NewLandmark });

/** The same form as for a landmark that is there, empty. */
function NewLandmark() {
  return (
    <EditLanguageProvider>
      <LandmarkEditor landmark={null} />
    </EditLanguageProvider>
  );
}
