import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, EllipsisVertical, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Checkbox } from "@/components/_shadcn/ui/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { EditorBar } from "@/components/content/editor-bar.tsx";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { ChoiceCards } from "@/components/form/choice-cards.tsx";
import { DeleteDialog } from "@/components/form/delete-dialog.tsx";
import { FieldLock } from "@/components/form/field-lock.tsx";
import { ImageField } from "@/components/form/image-field.tsx";
import { LeaveDialog } from "@/components/form/leave-dialog.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SaveState } from "@/components/form/save-state.tsx";
import { TagsField } from "@/components/form/tags-field.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { BAR_BUTTON, BAR_ICON } from "@/components/pages/editor/layout.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import {
  createResumeEntryMutation,
  deleteResumeEntryMutation,
  listResumeEntriesQueryKey,
  updateResumeEntryMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ResumeEntry } from "@/lib/api/internal/types.gen.ts";
import { useFormProblems } from "@/lib/form/use-form-problems.ts";
import { useManualSave, useSaveShortcut } from "@/lib/form/use-manual-save.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import {
  type ResumeForm,
  resumeForm,
  resumeInput,
  resumeProblems,
} from "@/lib/modules/resume-entry.ts";
import { withTypedTags } from "@/lib/modules/tags.ts";
import { MonthField } from "./month-field.tsx";
import { RESUME_KINDS } from "./resume-kinds.ts";

const LIST = { to: "/resume" } as const;

/**
 * A resume entry, or the form for a new one (design system: PageResumeEntry). There is no draft:
 * "Save" checks everything and counts on the website at once. A new one leads back to the list.
 */
export function ResumeEntryEditor({ entry }: { entry: ResumeEntry | null }) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation(createResumeEntryMutation());
  const update = useMutation(updateResumeEntryMutation());
  const remove = useMutation(deleteResumeEntryMutation());
  const [form, setForm] = useState(() => resumeForm(entry));
  const [deleting, setDeleting] = useState(false);
  /** A logo on its way: saving now would leave it out. */
  const [uploading, setUploading] = useState(false);
  const problems = useFormProblems({
    // One of the tags, or their number: either shows at the field.
    pathOf: (path) => (path.startsWith("tags.") ? "tags" : path),
  });
  const { errors } = problems;
  const {
    dirty,
    saving,
    saved,
    release,
    blocker,
    save: start,
  } = useManualSave(form, send, { busy: uploading });
  const refresh = () => queryClient.invalidateQueries({ queryKey: listResumeEntriesQueryKey() });
  const name =
    localized(form.title).trim() ||
    form.organization.trim() ||
    (entry?.organization.name ?? t("resume.new"));

  const change = (next: Partial<ResumeForm>, ...paths: string[]) => {
    setForm((current) => ({ ...current, ...next }));
    problems.clear(...paths);
  };

  async function send(sent: ResumeForm) {
    const body = resumeInput(sent);
    try {
      if (entry) {
        await update.mutateAsync({ path: { id: entry.id }, body });
        void refresh();
      } else {
        await create.mutateAsync({ body });
        release();
        toast.success(t("resume.created", { name }));
        await refresh();
        void navigate(LIST);
      }
      return true;
    } catch (error) {
      problems.fail(error);
      return false;
    }
  }

  function save() {
    if (!dirty || saving || uploading) return;
    const next = withTypedTags(form);
    setForm(next);
    const found = resumeProblems(next);
    if (found.length > 0) problems.show(found);
    else start(next);
  }
  useSaveShortcut(save);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorBar
        title={name}
        back={
          <Link
            {...LIST}
            aria-label={t("resume.back")}
            className={cn(
              "inline-flex shrink-0 items-center justify-center hover:bg-muted",
              BAR_ICON,
            )}
          >
            <ArrowLeft aria-hidden className="size-4" />
          </Link>
        }
      >
        <SaveState saving={saving} dirty={dirty || uploading} saved={saved} />
        {entry && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  className={BAR_ICON}
                  aria-label={t("pages.editor.more")}
                />
              }
            >
              <EllipsisVertical aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
                <Trash2 aria-hidden />
                {t("modules.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button
          size="sm"
          className={BAR_BUTTON}
          disabled={!dirty || saving || uploading}
          onClick={save}
        >
          {t("resume.save")}
        </Button>
      </EditorBar>

      {/* `relative` keeps hidden inputs inside, as in the shell. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <FieldLock
          // One that exists stays open and keeps what is typed in the meantime.
          locked={saving && !entry}
          className="@container mx-auto w-full max-w-[80ch] p-4 md:p-6"
        >
          <div className="grid items-start gap-4 @min-[30rem]:grid-cols-2 *:col-span-full">
            <PlainField id={fieldId("kind")} label={t("resume.kind")}>
              <ChoiceCards
                id={fieldId("kind")}
                label={t("resume.kind")}
                value={form.kind}
                options={RESUME_KINDS.map((kind) => ({
                  value: kind,
                  label: t(`resume.kinds.${kind}`),
                  text: t(`resume.kindText.${kind}`),
                }))}
                onChange={(kind) => change({ kind }, "kind")}
                className="@min-[30rem]:grid-cols-3"
              />
            </PlainField>
            <LocalizedField
              id={fieldId("title")}
              label={t("resume.title")}
              optional
              description={t("resume.titleText")}
              value={form.title}
              onChange={(title) => change({ title }, "title")}
              errors={problems.localized("title")}
              maxLength={120}
            />
            <Half>
              <PlainField
                id={fieldId("organization.name")}
                label={t("resume.organization")}
                error={errors["organization.name"]}
              >
                <Input
                  id={fieldId("organization.name")}
                  value={form.organization}
                  onChange={(event) =>
                    change({ organization: event.target.value }, "organization.name")
                  }
                  maxLength={120}
                  {...invalid(errors, "organization.name")}
                  className={CONTROL}
                />
              </PlainField>
            </Half>
            <Half>
              <PlainField
                id={fieldId("organization.url")}
                label={t("resume.link")}
                optional
                error={errors["organization.url"]}
              >
                <Input
                  id={fieldId("organization.url")}
                  value={form.url}
                  onChange={(event) => change({ url: event.target.value }, "organization.url")}
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={2000}
                  {...invalid(errors, "organization.url")}
                  className={CONTROL}
                />
              </PlainField>
            </Half>
            <Half>
              <MonthField
                id={fieldId("start")}
                label={t("resume.start")}
                value={form.start}
                // Whether the end is before it depends on both.
                onChange={(start) => change({ start }, "start", "end")}
                error={errors.start}
              />
            </Half>
            <Half>
              <MonthField
                id={fieldId("end")}
                label={t("resume.end")}
                value={form.end}
                onChange={(end) => change({ end }, "end")}
                error={errors.end}
                disabled={form.ongoing}
              >
                <label className="flex w-fit! cursor-pointer items-center gap-2 py-1">
                  <Checkbox
                    checked={form.ongoing}
                    onCheckedChange={(ongoing) => change({ ongoing }, "end")}
                    // It locks the month beside it, but stays usable itself.
                    className="group-has-disabled/field:opacity-100"
                  />
                  {t("resume.ongoing")}
                </label>
              </MonthField>
            </Half>
            <ImageField
              id={fieldId("logo")}
              label={t("resume.logo")}
              optional
              purpose="logo"
              value={form.logo}
              onChange={(logo) => change({ logo }, "logo")}
              onBusy={setUploading}
              error={errors.logo}
            />
            <TagsField
              id={fieldId("tags")}
              tags={form.tags}
              text={form.tagText}
              onChange={(tags, tagText) => change({ tags, tagText }, "tags")}
              error={errors.tags}
            />
          </div>
        </FieldLock>
      </div>

      {entry && (
        <DeleteDialog
          open={deleting}
          title={t("resume.deleteQuestion", { name })}
          text={t("resume.deleteText")}
          onClose={() => setDeleting(false)}
          onDelete={async () => {
            await remove.mutateAsync({ path: { id: entry.id } });
            release();
            toast.success(t("resume.deleted", { name }));
            await refresh();
            void navigate(LIST);
          }}
        />
      )}
      <LeaveDialog
        open={blocker.status === "blocked"}
        title={t("resume.leaveQuestion")}
        text={t("resume.leaveText", { name })}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </div>
  );
}

/** One of two fields side by side, once there is room. */
const Half = ({ children }: { children: ReactNode }) => (
  <div className="min-w-0 @min-[30rem]:col-span-1!">{children}</div>
);

const invalid = (errors: Record<string, string>, path: string) =>
  errors[path] === undefined
    ? {}
    : { "aria-invalid": true, "aria-describedby": `${fieldId(path)}-error` };
