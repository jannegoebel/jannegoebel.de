import { CircleAlert, ImageIcon, LoaderCircle, TriangleAlert } from "lucide-react";
import { type DragEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { FIELD_HEAD } from "@/components/auth/auth-page.tsx";
import { Optional } from "./optional.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import type { Image, Upload, UploadPurposeInput } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { checkImage, IMAGE_TYPES, uploadImage } from "@/lib/uploads/upload-image.ts";

type State =
  | { step: "idle" }
  | {
      step: "uploading";
      share: number;
      file: File;
    }
  | { step: "processing"; file: File }
  | { step: "refused"; code: string }
  | { step: "failed"; failure: NonNullable<Upload["failure"]> }
  | { step: "unavailable" };

/** Touch height below md, as every control of the design system. */
const ACTION = "h-control-touch md:h-control-sm";

/**
 * One image in a form (design system: ImageField): a dropzone while empty, then a thumbnail with
 * its state and the actions to replace or remove it. The file goes straight to the bucket;
 * `onChange` gets the image once its variants are ready, or null when it is removed.
 */
export function ImageField({
  id: target,
  label,
  description,
  error,
  optional = false,
  purpose,
  value,
  onChange,
  onBusy,
}: {
  /** The element "Go to field" focuses. */
  id?: string;
  label: string;
  description?: string;
  /** From outside, e.g. a required image that is missing. */
  error?: string;
  /** Says beside the label that the field may stay empty. */
  optional?: boolean;
  /** Anything but a content image. A logo shows as a whole, everything else fills the square. */
  purpose?: UploadPurposeInput;
  value: Image | null;
  onChange: (image: Image | null) => void;
  /** Whether an image is on its way, which leaving would stop. */
  onBusy?: (busy: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const translateError = useTranslateError();
  const id = useId();
  const fit = purpose === "logo" ? "contain" : "cover";
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);
  const [state, setState] = useState<State>({ step: "idle" });
  const [dragging, setDragging] = useState(false);

  // Leaving the page stops the upload; the API deletes what was never completed.
  useEffect(() => () => running.current?.abort(), []);

  const busy = state.step === "uploading" || state.step === "processing";
  useEffect(() => {
    onBusy?.(busy);
    return () => onBusy?.(false);
  }, [busy, onBusy]);

  async function start(file: File) {
    const refused = checkImage(file);
    if (refused) return setState({ step: "refused", code: refused });

    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setState({ step: "uploading", share: 0, file });
    try {
      const upload = await uploadImage(file, {
        purpose,
        signal: controller.signal,
        onProgress: (progress) =>
          setState(
            progress.step === "uploading"
              ? { step: "uploading", share: progress.share, file }
              : { step: "processing", file },
          ),
      });
      if (upload.image) {
        setState({ step: "idle" });
        onChange(upload.image);
      } else {
        setState({
          step: "failed",
          failure: upload.failure ?? "processing_failed",
        });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = errorCode(error);
      setState(
        code === "storage_unavailable" ? { step: "unavailable" } : { step: "refused", code },
      );
    } finally {
      if (running.current === controller) running.current = null;
    }
  }

  function cancel() {
    running.current?.abort();
    setState({ step: "idle" });
  }

  function remove() {
    const removed = value;
    onChange(null);
    toast(t("imageField.removed"), {
      action: { label: t("imageField.undo"), onClick: () => onChange(removed) },
    });
  }

  const choose = () => input.current?.click();
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void start(file);
  };

  const invalid = state.step === "refused" || state.step === "failed" || error !== undefined;
  const errorId = `${id}-error`;
  const megabytes = (bytes: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024);

  const dropzone = (
    <button
      type="button"
      onClick={choose}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      data-active={dragging || undefined}
      aria-describedby={invalid ? errorId : undefined}
      className={cn(
        "grid min-h-24 w-full place-items-center content-center gap-2 border border-dashed border-input p-4 text-center text-muted-foreground outline-none",
        "hover:border-ring hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
        "data-active:border-ring data-active:bg-muted data-active:text-foreground [&_svg]:size-6",
      )}
    >
      <ImageIcon aria-hidden />
      <span>
        {t("imageField.drop")}{" "}
        <span className="text-primary-ink underline underline-offset-4">
          {t("imageField.choose")}
        </span>
      </span>
      <span>{t("imageField.rules")}</span>
    </button>
  );

  let content;
  if (state.step === "unavailable") {
    content = (
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>{t("imageField.unavailable")}</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-2">
          <p>{t("imageField.unavailableText")}</p>
          <Button
            variant="outline"
            size="sm"
            className={ACTION}
            onClick={() => setState({ step: "idle" })}
          >
            {t("imageField.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (state.step === "uploading" || state.step === "processing") {
    const uploading = state.step === "uploading";
    content = (
      <Row
        thumbnail={
          <>
            <LocalPreview file={state.file} fit={fit} />
            {uploading ? (
              <span
                role="progressbar"
                aria-label={t("imageField.uploading")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.share * 100)}
                className="absolute inset-x-0 bottom-0 h-0.75 bg-muted"
              >
                <span
                  className="block h-full bg-primary"
                  style={{ width: `${state.share * 100}%` }}
                />
              </span>
            ) : (
              <span className="absolute inset-0 grid place-items-center bg-background/60">
                <LoaderCircle
                  aria-hidden
                  className="size-6 animate-spin motion-reduce:animate-none"
                />
              </span>
            )}
          </>
        }
        title={
          uploading
            ? t("imageField.uploadingShare", {
                share: Math.round(state.share * 100),
              })
            : t("imageField.processing")
        }
        meta={
          uploading
            ? `${state.file.name} · ${megabytes(state.file.size)} MB`
            : t("imageField.processingText")
        }
        actions={
          uploading && (
            <Button variant="outline" size="sm" className={ACTION} onClick={cancel}>
              {t("imageField.cancel")}
            </Button>
          )
        }
      />
    );
  } else if (state.step === "failed") {
    content = (
      <Row
        thumbnail={
          <span className="grid size-full place-items-center bg-muted text-destructive">
            <TriangleAlert aria-hidden className="size-6" />
          </span>
        }
        title={
          <Badge variant="outline" className="border-destructive/40 text-destructive">
            <CircleAlert aria-hidden />
            {t("imageField.error")}
          </Badge>
        }
        meta={<span id={errorId}>{t(`imageField.failure.${state.failure}`)}</span>}
        actions={
          <Button variant="outline" size="sm" className={ACTION} onClick={choose}>
            {t("imageField.chooseOther")}
          </Button>
        }
      />
    );
  } else if (value && state.step !== "refused") {
    const smallest = value.variants[0] ?? value;
    content = (
      <Row
        thumbnail={
          <img
            src={smallest.url}
            alt=""
            className={cn("size-full", fit === "cover" ? "object-cover" : "object-contain")}
            style={{ backgroundColor: (fit === "cover" && value.color) || undefined }}
          />
        }
        title={`${value.width} × ${value.height}`}
        meta={t("imageField.sizes", { count: value.variants.length })}
        actions={
          <>
            <Button variant="outline" size="sm" className={ACTION} onClick={choose}>
              {t("imageField.replace")}
            </Button>
            <Button variant="ghost" size="sm" className={ACTION} onClick={remove}>
              {t("imageField.remove")}
            </Button>
          </>
        }
      />
    );
  } else {
    content = dropzone;
  }

  return (
    <Field data-invalid={invalid || undefined}>
      {/* As high as the language tabs of the fields beside it. */}
      <div className={FIELD_HEAD}>
        <FieldLabel htmlFor={id} className="font-medium">
          {label}
          {optional && <Optional />}
        </FieldLabel>
      </div>
      <input
        ref={input}
        id={id}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file can be chosen again after an error.
          event.target.value = "";
          if (file) void start(file);
        }}
      />
      <div id={target} tabIndex={target ? -1 : undefined} className="outline-none">
        {content}
      </div>
      {state.step === "refused" ? (
        <FieldError id={errorId}>{translateError(state.code)}</FieldError>
      ) : (
        error !== undefined && <FieldError id={errorId}>{error}</FieldError>
      )}
      {description && !invalid && <FieldDescription>{description}</FieldDescription>}
    </Field>
  );
}

function Row({
  thumbnail,
  title,
  meta,
  actions,
}: {
  thumbnail: React.ReactNode;
  title: React.ReactNode;
  meta: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-start gap-3 md:grid-cols-[6rem_minmax(0,1fr)]">
      <div className="relative aspect-square overflow-hidden bg-muted ring-1 ring-card-ring">
        {thumbnail}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-medium wrap-break-word">{title}</p>
        <p className="wrap-break-word text-muted-foreground">{meta}</p>
        {actions && <div className="mt-1 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Thumbnail size in device pixels: 6rem at up to 2x, enough for the 5rem and 6rem boxes. */
const PREVIEW_PIXELS = 192;

/**
 * The chosen file as a square thumbnail while it uploads, cropped or fitted like `object-fit`.
 * Drawn on a canvas: no address made from the file reaches the page. A file the browser cannot
 * decode leaves the square empty; the worker says why.
 */
export function LocalPreview({ file, fit = "cover" }: { file: File; fit?: "cover" | "contain" }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    void createImageBitmap(file)
      .then((bitmap) => {
        const context = canvas.current?.getContext("2d");
        if (!cancelled && context) {
          const scales = [PREVIEW_PIXELS / bitmap.width, PREVIEW_PIXELS / bitmap.height];
          const scale = fit === "cover" ? Math.max(...scales) : Math.min(...scales);
          const width = bitmap.width * scale;
          const height = bitmap.height * scale;
          context.drawImage(
            bitmap,
            (PREVIEW_PIXELS - width) / 2,
            (PREVIEW_PIXELS - height) / 2,
            width,
            height,
          );
        }
        bitmap.close();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [file, fit]);
  return (
    <canvas
      ref={canvas}
      width={PREVIEW_PIXELS}
      height={PREVIEW_PIXELS}
      aria-hidden
      className="size-full"
    />
  );
}
