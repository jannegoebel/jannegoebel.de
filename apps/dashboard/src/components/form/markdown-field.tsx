import { LANGUAGES, type Language, type Localized } from "@jg/content/plain";
import { ImageIcon, RefreshCw } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Textarea } from "@/components/_shadcn/ui/textarea.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LocalizedFrame } from "@/components/content/localized-field.tsx";
import type { MarkdownEditorHandle } from "@/components/markdown-editor/markdown-editor.tsx";
import { onDemand } from "@/lib/on-demand.ts";
import { IMAGE_TYPES } from "@/lib/uploads/upload-image.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useStartUpload } from "@/lib/uploads/use-uploads.ts";

// CodeMirror, 107 kB: only for pages that show such a field.
const useEditorCode = onDemand(() => import("@/components/markdown-editor/markdown-editor.tsx"));

/** The editor as high as its place, so a click anywhere in it leads into the text. */
const FILL =
  "flex flex-1 flex-col [&_.cm-content]:self-stretch [&_.cm-editor]:flex-1 [&_.cm-scroller]:flex-1";

const TEXT = "max-md:type-input-mobile md:type-ui md:leading-normal";

/**
 * Markdown in both languages (design system: MarkdownField): the editor, below it "Bild einfügen".
 * An image goes into the text as `![](upload:<id>)` once it is ready. Its alt text goes into the
 * brackets; without one, the language is not ready. If the editor's code does not load, a plain
 * text area takes its place: only images have to wait.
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
  images = true,
  fill = false,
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
  /** Whether the text can have images; without, one pasted or dropped is refused. */
  images?: boolean;
  /** Takes the height its column has to give, for a text that is the whole page. */
  fill?: boolean;
}) {
  const { t } = useTranslation();
  const upload = useStartUpload();
  const { code, failed, retry } = useEditorCode();
  const editors = useRef<Partial<Record<Language, MarkdownEditorHandle | null>>>({});
  const input = useRef<HTMLInputElement>(null);
  const { language } = useEditLanguage();

  return (
    <LocalizedFrame
      id={id}
      label={label}
      value={value}
      description={description}
      errors={errors}
      warnings={warnings}
      required={required}
      checked={checked}
      className={cn(fill && "flex-1")}
      onLabelClick={() =>
        code ? editors.current[language]?.focus() : document.getElementById(id)?.focus()
      }
      below={
        failed ? (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-foreground">
            <p role="status" className="flex-[1_1_14rem] text-warning">
              {t("onDemand.editor")}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-control-touch md:h-control-sm"
              onClick={retry}
            >
              <RefreshCw aria-hidden />
              {t("onDemand.retry")}
            </Button>
          </div>
        ) : !images ? undefined : (
          // Not red with an invalid field: these are actions, not the problem.
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-foreground">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-control-touch md:h-control-sm"
              onClick={() => input.current?.click()}
            >
              <ImageIcon aria-hidden />
              {t("markdownField.insertImage")}
            </Button>
            <span className="text-muted-foreground">{t("markdownField.hint")}</span>
            <input
              ref={input}
              type="file"
              multiple
              accept={IMAGE_TYPES.join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                editors.current[language]?.insertImages(files);
              }}
            />
          </div>
        )
      }
    >
      {({ invalid, describedBy }) =>
        code ? (
          // Both stay: each keeps its undo and its uploads while the other one shows.
          LANGUAGES.map((each) => (
            <div
              key={each}
              hidden={each !== language}
              className={cn(fill && "flex flex-1 flex-col")}
            >
              <code.MarkdownEditor
                ref={(handle) => {
                  editors.current[each] = handle;
                }}
                id={each === language ? id : undefined}
                value={value[each]}
                onChange={(text) => onChange((current) => ({ ...current, [each]: text }))}
                upload={images ? upload : undefined}
                onImagesRefused={() => toast.error(t("markdownField.noImages"))}
                labelledBy={`${id}-label`}
                describedBy={each === language ? describedBy : undefined}
                invalid={each === language && invalid}
                lang={each}
                className={cn(fill && FILL)}
              />
            </div>
          ))
        ) : failed ? (
          <Textarea
            key={language}
            id={id}
            value={value[language]}
            onChange={({ target }) =>
              onChange((current) => ({ ...current, [language]: target.value }))
            }
            aria-labelledby={`${id}-label`}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            lang={language}
            className={cn("min-h-40 font-mono", fill && "flex-1", TEXT)}
          />
        ) : (
          <Loading text={value[language]} fill={fill} />
        )
      }
    </LocalizedFrame>
  );
}

/** The text in the same place and size until the editor is there. */
function Loading({ text, fill }: { text: string; fill: boolean }) {
  return (
    <div
      aria-busy
      data-slot="field-loading"
      className={cn(
        "min-h-40 border border-input px-2.5 py-2 font-mono wrap-break-word whitespace-pre-wrap",
        fill && "flex-1",
        TEXT,
      )}
    >
      {text}
    </div>
  );
}
