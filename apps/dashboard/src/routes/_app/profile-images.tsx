import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { LoaderCircle, Trash2, TriangleAlert, Upload } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { LoadError } from "@/components/content/list-states.tsx";
import { DeleteDialog } from "@/components/form/delete-dialog.tsx";
import { LocalPreview } from "@/components/form/image-field.tsx";
import { Page } from "@/components/page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { selectData } from "@/lib/api/client.ts";
import {
  addProfileImageMutation,
  deleteProfileImageMutation,
  listProfileImagesOptions,
  listProfileImagesQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ProfileImage } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { IMAGE_TYPES } from "@/lib/uploads/upload-image.ts";
import { useUploads } from "@/lib/uploads/use-uploads.ts";

export const Route = createFileRoute("/_app/profile-images")({ component: ProfileImagesPage });

const ACTION = "h-control-touch md:h-control-sm";

/**
 * The images one of which the contact page and the sidebar show at random, the newest first
 * (design system: PageProfileImages). One counts as soon as it is processed; nothing is saved.
 */
function ProfileImagesPage() {
  const { t } = useTranslation();
  const { date } = useDateFormat();
  const queryClient = useQueryClient();
  const images = useQuery({ ...listProfileImagesOptions(), select: selectData });
  const add = useMutation(addProfileImageMutation());
  const remove = useMutation(deleteProfileImageMutation());
  const uploads = useUploads("profile-image");
  const [failed, setFailed] = useState<{ key: string; file: string; message: string }[]>([]);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Kept while its dialog closes.
  const [marked, setMarked] = useState<ProfileImage | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dropzone = useRef<HTMLButtonElement>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: listProfileImagesQueryKey() });

  function start(files: FileList | null) {
    for (const file of Array.from(files ?? [])) {
      uploads.start(file, {
        onReady: async (image) => {
          await add.mutateAsync({ body: { upload: image.id } });
          await refresh();
        },
        onFailed: (message) =>
          setFailed((current) => [
            { key: crypto.randomUUID(), file: file.name, message },
            ...current,
          ]),
      });
    }
  }

  return (
    <Page title={t("nav.profileImages")}>
      <p className="text-muted-foreground">{t("profileImages.text")}</p>
      <button
        ref={dropzone}
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          start(event.dataTransfer.files);
        }}
        data-active={dragging || undefined}
        className={cn(
          "grid min-h-32 w-full place-items-center content-center gap-2 border border-dashed border-input p-4 text-center text-muted-foreground outline-none",
          "hover:border-ring hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
          "data-active:border-ring data-active:bg-muted data-active:text-foreground [&_svg]:size-6",
        )}
      >
        <Upload aria-hidden />
        <span>
          {t("profileImages.drop")}{" "}
          <span className="text-primary-ink underline underline-offset-4">
            {t("imageField.choose")}
          </span>
        </span>
        <span>{t("imageField.rules")}</span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={IMAGE_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          start(event.target.files);
          // The same file can be chosen again after an error.
          event.target.value = "";
        }}
      />
      {images.isError && !images.data && (
        <LoadError
          title={t("profileImages.loadError")}
          text={t("modules.nothingLost")}
          onRetry={() => void images.refetch()}
        />
      )}
      {images.data?.length === 0 && uploads.running.length === 0 && failed.length === 0 && (
        <p className="text-muted-foreground">{t("profileImages.empty")}</p>
      )}
      <ul
        aria-label={t("profileImages.list")}
        className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4 empty:hidden"
      >
        {uploads.running.map(({ key, file, step, share }) => (
          <Tile
            key={key}
            image={
              <>
                <LocalPreview file={file} />
                <span className="absolute inset-0 grid place-items-center bg-background/60 font-medium">
                  {step === "uploading" ? (
                    <span
                      role="progressbar"
                      aria-label={t("imageField.uploading")}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(share * 100)}
                    >
                      {t("profileImages.share", { share: Math.round(share * 100) })}
                    </span>
                  ) : (
                    <LoaderCircle
                      aria-hidden
                      className="size-6 animate-spin motion-reduce:animate-none"
                    />
                  )}
                </span>
              </>
            }
            text={t(step === "uploading" ? "profileImages.uploading" : "imageField.processing")}
            action={
              step === "uploading" && (
                <Button
                  variant="ghost"
                  size="sm"
                  className={ACTION}
                  aria-label={t("profileImages.actionFor", {
                    action: t("profileImages.cancel"),
                    name: file.name,
                  })}
                  onClick={() => uploads.cancel(key)}
                >
                  {t("profileImages.cancel")}
                </Button>
              )
            }
          />
        ))}
        {failed.map(({ key, file, message }) => (
          <Tile
            key={key}
            image={
              <span className="grid size-full place-items-center text-destructive">
                <TriangleAlert aria-hidden className="size-6" />
              </span>
            }
            text={
              <span role="alert" className="text-destructive">
                <span className="block truncate">{file}</span>
                {message}
              </span>
            }
            action={
              <Button
                variant="ghost"
                size="sm"
                className={ACTION}
                aria-label={t("profileImages.actionFor", {
                  action: t("profileImages.remove"),
                  name: file,
                })}
                onClick={() => setFailed((current) => current.filter((each) => each.key !== key))}
              >
                {t("profileImages.remove")}
              </Button>
            }
          />
        ))}
        {images.data?.map((each) => (
          <Tile
            key={each.id}
            image={<Portrait image={each} />}
            text={date(each.createdAt)}
            action={
              <Button
                variant="ghost"
                size="sm"
                className={ACTION}
                aria-label={t("profileImages.actionFor", {
                  action: t("profileImages.delete"),
                  name: date(each.createdAt),
                })}
                onClick={() => {
                  remove.reset();
                  setMarked(each);
                  setDeleting(true);
                }}
              >
                <Trash2 aria-hidden />
                {t("profileImages.delete")}
              </Button>
            }
          />
        ))}
        {images.isPending &&
          [1, 2, 3].map((each) => (
            <li key={each} aria-hidden className="grid justify-items-center">
              <Skeleton className="size-32 rounded-full" />
            </li>
          ))}
      </ul>

      <DeleteDialog
        open={deleting}
        title={t("profileImages.deleteQuestion")}
        text={t("profileImages.deleteText")}
        onClose={() => setDeleting(false)}
        // The button that opened it is gone with the image.
        finalFocus={() => (remove.isSuccess ? dropzone.current : true)}
        onDelete={async () => {
          if (!marked) return;
          await remove.mutateAsync({ path: { id: marked.id } });
          toast.success(t("profileImages.deleted"));
          await refresh();
        }}
      >
        {marked && (
          <span className="block size-32 overflow-hidden rounded-full bg-muted ring-1 ring-card-ring">
            <Portrait image={marked} />
          </span>
        )}
      </DeleteDialog>
    </Page>
  );
}

/** Cut from the middle, as the website shows it. 8rem at up to 2x: the second size, 320 pixels. */
function Portrait({ image: { image } }: { image: ProfileImage }) {
  return (
    <img
      src={(image.variants[1] ?? image).url}
      alt=""
      loading="lazy"
      className="size-full object-cover"
      style={{ backgroundColor: image.color ?? undefined }}
    />
  );
}

function Tile({ image, text, action }: { image: ReactNode; text: ReactNode; action: ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-1 text-center">
      <span className="relative block aspect-square w-32 max-w-full overflow-hidden rounded-full bg-muted ring-1 ring-card-ring">
        {image}
      </span>
      <span className="max-w-full wrap-break-word text-muted-foreground">{text}</span>
      {action}
    </li>
  );
}
