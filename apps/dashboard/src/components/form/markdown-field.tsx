import type { Language, Localized } from "@jg/content/plain";
import { ImageIcon, LoaderCircle } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { IMAGE_TYPES } from "@/lib/uploads/upload-image.ts";
import { useUploads } from "@/lib/uploads/use-uploads.ts";
import { LocalPreview } from "./image-field.tsx";

/** Touch height below md, as every control of the design system. */
const ACTION = "h-control-touch md:h-control-sm";

/** `![…](upload:<id>)`, whatever its alt text became meanwhile. */
const snippetOf = (id: string) => new RegExp(String.raw`!\[[^\]]*\]\(upload:${id}\)`);

/**
 * Markdown in both languages (design system: MarkdownField): a monospace text area, below it
 * "Bild einfügen". The image goes in as `![](upload:<id>)` at the cursor as soon as the API knows
 * its id, and leaves again if the upload fails or is cancelled. Its alt text goes into the
 * brackets; without one, the language is not ready.
 *
 * `onChange` gets an update, because an upload lands after the text may have changed.
 */
export function MarkdownField({
  id,
  label,
  value,
  onChange,
  description,
  errors,
  warnings,
  required = false,
  checked = false,
  rows = 8,
}: {
  id: string;
  label: string;
  value: Localized<string>;
  onChange: (update: (current: Localized<string>) => Localized<string>) => void;
  description?: ReactNode;
  errors?: Partial<Record<Language, string>>;
  warnings?: Partial<Record<Language, string>>;
  required?: boolean;
  checked?: boolean;
  rows?: number;
}) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();
  const area = useRef<HTMLTextAreaElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const uploads = useUploads();
  const [failure, setFailure] = useState<string | null>(null);

  function insert(file: File) {
    setFailure(null);
    // Where the cursor was when the file was chosen, in the language shown then.
    const into = language;
    const at = area.current?.selectionEnd ?? value[into].length;
    uploads.start(file, {
      onCreated: (upload) =>
        onChange((current) => {
          const text = current[into];
          const cursor = Math.min(at, text.length);
          const before = text.slice(0, cursor);
          const after = text.slice(cursor);
          // An image of its own paragraph, unless the text around it is empty.
          const lead =
            before === ""
              ? ""
              : before.endsWith("\n\n")
                ? ""
                : before.endsWith("\n")
                  ? "\n"
                  : "\n\n";
          const trail =
            after === ""
              ? ""
              : after.startsWith("\n\n")
                ? ""
                : after.startsWith("\n")
                  ? "\n"
                  : "\n\n";
          return { ...current, [into]: `${before}${lead}![](upload:${upload})${trail}${after}` };
        }),
      onEnd: (message, upload) => {
        if (message) setFailure(message);
        if (upload) {
          onChange((current) => ({
            ...current,
            [into]: current[into].replace(snippetOf(upload), ""),
          }));
        }
      },
    });
  }

  return (
    <LocalizedField
      id={id}
      label={label}
      value={value}
      onChange={(next) => onChange(() => next)}
      description={description}
      errors={errors}
      warnings={warnings}
      required={required}
      checked={checked}
      rows={rows}
      inputRef={area}
      below={
        // Not red with an invalid field: these are actions, not the problem.
        <div className="flex flex-col gap-2 text-foreground">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={ACTION}
              onClick={() => input.current?.click()}
            >
              <ImageIcon aria-hidden />
              {t("markdownField.insertImage")}
            </Button>
            <span className="text-muted-foreground">{t("markdownField.hint")}</span>
            <input
              ref={input}
              type="file"
              accept={IMAGE_TYPES.join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) insert(file);
              }}
            />
          </div>
          {failure && (
            <p role="alert" className="text-destructive">
              {failure}
            </p>
          )}
          {uploads.running.map((upload) => (
            <div
              key={upload.key}
              className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3"
            >
              <div className="relative aspect-square overflow-hidden bg-muted ring-1 ring-card-ring">
                <LocalPreview file={upload.file} />
                {upload.step === "processing" && (
                  <span className="absolute inset-0 grid place-items-center bg-background/60">
                    <LoaderCircle
                      aria-hidden
                      className="size-4 animate-spin motion-reduce:animate-none"
                    />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="font-medium">
                  {upload.step === "uploading"
                    ? t("imageField.uploadingShare", { share: Math.round(upload.share * 100) })
                    : t("imageField.processing")}
                </p>
                <p className="truncate text-muted-foreground">
                  {upload.file.name} · {t("markdownField.atCursor")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={ACTION}
                onClick={() => uploads.cancel(upload.key)}
              >
                {t("imageField.cancel")}
              </Button>
            </div>
          ))}
        </div>
      }
    />
  );
}
