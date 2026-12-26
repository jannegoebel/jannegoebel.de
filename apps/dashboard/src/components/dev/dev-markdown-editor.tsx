import { ImageIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Checkbox } from "@/components/_shadcn/ui/checkbox.tsx";
import { FieldError } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { Label } from "@/components/_shadcn/ui/label.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { LanguageTabs } from "@/components/content/localized-field.tsx";
import { EditLanguage } from "@/components/content/edit-language-context.ts";
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
  type StartUpload,
} from "@/components/markdown-editor/markdown-editor.tsx";
import { IMAGE_TYPES } from "@/lib/uploads/upload-image.ts";
import { LANGUAGES, type Language, type Localized } from "@jg/content/plain";

// A developer's page: plain English, no translations.

const SAMPLE: Localized<string> = {
  de: `Personal v2 ist die zweite Version meiner Website: ein **Fastify**-Backend, ein *privates* Dashboard und eine öffentliche Seite. [Mehr zur Architektur](/architektur)

## Stack

- Headless-API mit OpenAPI
- Dashboard mit TanStack

![Architektur](upload:6f1c2a9e)

Start mit \`pnpm dev\`.`,
  en: "",
};

/**
 * The spike of phase 4 (S1): the Markdown editor on its own, to be tried on a phone. Uploads are
 * pretended, so it needs neither the API nor a session.
 */
export function DevMarkdownEditor() {
  const [text, setText] = useState(SAMPLE);
  const [language, setLanguage] = useState<Language>("de");
  const [invalid, setInvalid] = useState(false);
  const [failing, setFailing] = useState(false);
  const editors = useRef<Partial<Record<Language, MarkdownEditorHandle | null>>>({});
  const input = useRef<HTMLInputElement>(null);

  const upload: StartUpload = (file, { signal, onProgress, onReady, onFailed }) => {
    let share = 0;
    const timer = setInterval(() => {
      share += 0.1;
      if (share < 1) return onProgress({ step: "uploading", share });
      if (share < 1.5) return onProgress({ step: "processing" });
      clearInterval(timer);
      if (failing || file.size === 0) onFailed("Die Datei ließ sich nicht als Bild lesen.");
      else onReady(Math.random().toString(16).slice(2, 10));
    }, 200);
    signal.addEventListener("abort", () => clearInterval(timer), { once: true });
  };

  return (
    <EditLanguage value={{ language, setLanguage }}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="before">Field before</Label>
          <Input id="before" className={CONTROL} />
        </div>

        <div className="flex flex-col gap-2" data-testid="markdown-editor">
          <div className="flex items-center justify-between gap-2">
            {/* Not a <label>: that would only focus an input, a text area or a select. */}
            <span
              id="content-label"
              className={invalid ? "font-medium text-destructive" : "font-medium"}
              onClick={() => editors.current[language]?.focus()}
            >
              Inhalt
            </span>
            <LanguageTabs
              label="Inhalt"
              marked={LANGUAGES.filter((each) => text[each].trim() === "")}
            />
          </div>
          {/* Both stay: each keeps its undo and its uploads while the other one shows. */}
          {LANGUAGES.map((each) => (
            <div key={each} hidden={each !== language}>
              <MarkdownEditor
                ref={(handle) => {
                  editors.current[each] = handle;
                }}
                value={text[each]}
                onChange={(next) => setText((current) => ({ ...current, [each]: next }))}
                upload={upload}
                labelledBy="content-label"
                describedBy={invalid ? "content-error" : undefined}
                invalid={invalid}
                lang={each}
              />
            </div>
          ))}
          {invalid && <FieldError id="content-error">Dieses Feld hat einen Fehler.</FieldError>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-control-touch md:h-control-sm"
              onClick={() => input.current?.click()}
            >
              <ImageIcon aria-hidden />
              Bild einfügen
            </Button>
            <span className="text-muted-foreground">Auch per Drag-and-drop oder Einfügen</span>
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
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="after">Field after</Label>
          <Input id="after" className={CONTROL} />
        </div>

        <div className="flex flex-wrap gap-4">
          <Label>
            <Checkbox checked={invalid} onCheckedChange={(next) => setInvalid(next)} />
            Show an error
          </Label>
          <Label>
            <Checkbox checked={failing} onCheckedChange={(next) => setFailing(next)} />
            Uploads fail
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setText((current) => ({ ...current, [language]: SAMPLE.de }))}
          >
            Reset text
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          <p className="font-medium">What would be saved</p>
          <pre
            data-testid="saved"
            className="min-h-10 bg-muted p-3 break-words whitespace-pre-wrap text-muted-foreground"
          >
            {text[language]}
          </pre>
        </div>
      </div>
    </EditLanguage>
  );
}
