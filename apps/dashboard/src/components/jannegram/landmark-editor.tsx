import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, EllipsisVertical, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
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
import { DeleteDialog } from "@/components/form/delete-dialog.tsx";
import { FieldLock } from "@/components/form/field-lock.tsx";
import { ImageSet } from "@/components/form/image-set.tsx";
import { LeaveDialog } from "@/components/form/leave-dialog.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SaveState } from "@/components/form/save-state.tsx";
import { TagsField } from "@/components/form/tags-field.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { BAR_BUTTON, BAR_ICON } from "@/components/pages/editor/layout.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import {
  createLandmarkMutation,
  deleteLandmarkMutation,
  listLandmarksQueryKey,
  updateLandmarkMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Landmark } from "@/lib/api/internal/types.gen.ts";
import { missingLanguages } from "@/lib/content/localized.ts";
import { useFormProblems } from "@/lib/form/use-form-problems.ts";
import { useManualSave, useSaveShortcut } from "@/lib/form/use-manual-save.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import {
  type LandmarkForm,
  landmarkForm,
  landmarkInput,
  landmarkProblems,
  MAX_NAME_LENGTH,
  withPlace,
} from "@/lib/modules/landmark.ts";
import { withTypedTags } from "@/lib/modules/tags.ts";
import { useRememberImage } from "@/lib/uploads/use-uploads.ts";
import { LocationField } from "./location-field.tsx";

const LIST = { to: "/jannegram" } as const;

/** The field that shows a problem of the API, where it has none of its own. */
const pathOf = (path: string) =>
  path.startsWith("tags.") ? "tags" : /^images\.\d+\.image$/.test(path) ? "images" : path;

/**
 * A landmark, or the form for a new one (design system: PageLandmark). There is no draft: "Save"
 * checks everything and counts on the website at once. A new one leads back to the list.
 */
export function LandmarkEditor({ landmark }: { landmark: Landmark | null }) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const remember = useRememberImage();
  const create = useMutation(createLandmarkMutation());
  const update = useMutation(updateLandmarkMutation());
  const remove = useMutation(deleteLandmarkMutation());
  const [form, setForm] = useState(() => {
    // The form keeps ids; whoever shows the images need not ask the API for them.
    for (const { image } of landmark?.images ?? []) remember(image);
    return landmarkForm(landmark);
  });
  const [deleting, setDeleting] = useState(false);
  /** Images on their way: saving now would leave them out. */
  const [uploading, setUploading] = useState(false);
  const problems = useFormProblems({ pathOf });
  const { errors } = problems;
  const {
    dirty,
    saving,
    saved,
    release,
    blocker,
    save: start,
  } = useManualSave(form, send, { busy: uploading });
  const refresh = () => queryClient.invalidateQueries({ queryKey: listLandmarksQueryKey() });
  const name =
    localized(form.name).trim() || (landmark ? localized(landmark.name) : t("jannegram.new"));

  const change = (next: Partial<LandmarkForm>, ...paths: string[]) => {
    setForm((current) => ({ ...current, ...next }));
    problems.clear(...paths);
  };

  async function send(sent: LandmarkForm) {
    const body = landmarkInput(sent);
    try {
      if (landmark) {
        await update.mutateAsync({ path: { id: landmark.id }, body });
        void refresh();
      } else {
        await create.mutateAsync({ body });
        release();
        toast.success(t("jannegram.created", { name }));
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
    const found = landmarkProblems(next);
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
            aria-label={t("jannegram.back")}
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
        {landmark && (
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
          {t("jannegram.save")}
        </Button>
      </EditorBar>

      {/* `relative` keeps hidden inputs inside, as in the shell. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <FieldLock
          // One that exists stays open and keeps what is typed in the meantime.
          locked={saving && !landmark}
          className="@container mx-auto w-full max-w-[80ch] p-4 md:p-6"
        >
          <div className="grid items-start gap-4 @min-[30rem]:grid-cols-2">
            <div className="col-span-full min-w-0">
              <LocationField
                value={form.place}
                onChange={(place) => {
                  setForm((current) => withPlace(current, { ...current.place, ...place }));
                  problems.clear("location", ...(place.location ? ["name"] : []));
                }}
                errors={errors}
              />
            </div>
            <div className="col-span-full min-w-0">
              <LocalizedField
                id={fieldId("name")}
                label={t("jannegram.name")}
                value={form.name}
                onChange={(name) => change({ name }, "name")}
                errors={problems.localized("name")}
                maxLength={MAX_NAME_LENGTH}
              />
            </div>
            <PlainField
              id={fieldId("date")}
              label={t("jannegram.date")}
              optional
              error={errors.date}
            >
              <Input
                id={fieldId("date")}
                type="date"
                value={form.date}
                onChange={(event) => change({ date: event.target.value }, "date")}
                className={CONTROL}
              />
            </PlainField>
            <TagsField
              id={fieldId("tags")}
              tags={form.tags}
              text={form.tagText}
              onChange={(tags, tagText) => change({ tags, tagText }, "tags")}
              error={errors.tags}
            />
            <div className="col-span-full min-w-0">
              <PlainField
                id={fieldId("images")}
                label={t("jannegram.images")}
                error={errors.images}
              >
                <ImageSet
                  path="images"
                  label={t("jannegram.images")}
                  items={form.images}
                  create={(image) => ({ image, alt: { de: "", en: "" } })}
                  onChange={(update) => {
                    setForm((current) => ({ ...current, images: update(current.images) }));
                    problems.clear("images");
                  }}
                  chooseText={t("imageSet.chooseText")}
                  rules
                  marked={({ alt }) => missingLanguages(alt, true).length > 0}
                  reveal={problems.reveal}
                  onBusy={setUploading}
                  invalid={errors.images !== undefined}
                >
                  {({ alt }, index, changeImage) => (
                    <LocalizedField
                      id={fieldId(`images.${index}.alt`)}
                      label={t("imageSet.alt", { number: index + 1 })}
                      value={alt}
                      onChange={(alt) => changeImage({ alt })}
                      errors={problems.localized(`images.${index}.alt`)}
                      maxLength={200}
                    />
                  )}
                </ImageSet>
              </PlainField>
            </div>
          </div>
        </FieldLock>
      </div>

      {landmark && (
        <DeleteDialog
          open={deleting}
          title={t("jannegram.deleteQuestion", { name })}
          text={t("jannegram.deleteText", { name })}
          onClose={() => setDeleting(false)}
          onDelete={async () => {
            await remove.mutateAsync({ path: { id: landmark.id } });
            release();
            toast.success(t("jannegram.deleted", { name }));
            await refresh();
            void navigate(LIST);
          }}
        />
      )}
      <LeaveDialog
        open={blocker.status === "blocked"}
        title={t("jannegram.leaveQuestion")}
        text={t("jannegram.leaveText", { name })}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </div>
  );
}
