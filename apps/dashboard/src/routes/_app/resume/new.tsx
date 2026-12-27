import { createFileRoute } from "@tanstack/react-router";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { ResumeEntryEditor } from "@/components/resume/resume-entry-editor.tsx";

export const Route = createFileRoute("/_app/resume/new")({ component: NewResumeEntry });

/** The same form as for an entry that is there, empty. */
function NewResumeEntry() {
  return (
    <EditLanguageProvider>
      <ResumeEntryEditor entry={null} />
    </EditLanguageProvider>
  );
}
