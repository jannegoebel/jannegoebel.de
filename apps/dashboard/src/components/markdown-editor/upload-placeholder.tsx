import { LoaderCircle, TriangleAlert, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { LocalPreview } from "@/components/form/image-field.tsx";

export type ImageUpload = {
  key: string;
  file: File;
  /** The element inside the editor that shows it. */
  host: HTMLElement;
  progress:
    | { step: "uploading"; share: number }
    | { step: "processing" }
    | { step: "failed"; message: string };
};

/** Stands in the text while an image uploads, and says why when that fails. */
export function UploadPlaceholder({
  upload: { file, progress },
  onDismiss,
}: {
  upload: ImageUpload;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const failed = progress.step === "failed";
  return (
    <div className="px-2.5 py-1 font-mono type-ui">
      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 bg-card p-1 ring-1 ring-card-ring select-none">
        <div className="relative grid aspect-square place-items-center overflow-hidden bg-muted">
          {failed ? (
            <TriangleAlert aria-hidden className="size-4 text-destructive" />
          ) : (
            <LocalPreview file={file} />
          )}
          {progress.step === "processing" && (
            <span className="absolute inset-0 grid place-items-center bg-background/60">
              <LoaderCircle
                aria-hidden
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            </span>
          )}
        </div>
        <div className="min-w-0 font-normal">
          <p className="truncate">
            {progress.step === "uploading"
              ? t("imageField.uploadingShare", { share: Math.round(progress.share * 100) })
              : progress.step === "processing"
                ? t("imageField.processing")
                : file.name}
          </p>
          {failed ? (
            <p role="alert" className="text-destructive">
              {progress.message}
            </p>
          ) : (
            <p className="truncate text-muted-foreground">{file.name}</p>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-control-touch md:size-control-sm"
          aria-label={
            failed
              ? t("markdownField.dismiss", { name: file.name })
              : t("markdownField.cancelUpload", { name: file.name })
          }
          onClick={onDismiss}
        >
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}
