import { X } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { PlainField } from "@/components/form/plain-field.tsx";
import { withTags } from "@/lib/modules/resume-entry.ts";

/**
 * Tags as chips with an input behind them. Enter, a comma or leaving the field makes a tag of
 * what was typed; Backspace in the empty input takes the last one back.
 */
export function TagsField({
  id,
  tags,
  text,
  onChange,
  error,
}: {
  id: string;
  tags: string[];
  /** What is typed and not a tag yet. */
  text: string;
  onChange: (tags: string[], text: string) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const add = () => text && onChange(withTags(tags, text), "");
  return (
    <PlainField
      id={id}
      label={t("resume.tags")}
      optional
      description={t("resume.tagsText")}
      error={error}
    >
      <div
        className="flex flex-wrap items-center gap-1 border border-input p-1 focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-1 has-aria-invalid:ring-destructive/20 dark:bg-input/30"
        onClick={(event) => event.target === event.currentTarget && input.current?.focus()}
      >
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex h-9 max-w-full items-center bg-secondary pl-1.5 text-secondary-foreground md:h-control-xs"
          >
            <span className="truncate">{tag}</span>
            <button
              type="button"
              aria-label={t("resume.removeTag", { tag })}
              onClick={() => {
                onChange(
                  tags.filter((each) => each !== tag),
                  text,
                );
                input.current?.focus();
              }}
              className="grid h-full w-9 shrink-0 place-items-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset md:w-control-xs [&_svg]:size-3"
            >
              <X aria-hidden />
            </button>
          </span>
        ))}
        <input
          ref={input}
          id={id}
          value={text}
          onChange={(event) => {
            const typed = event.target.value;
            // A comma ends a tag, also in a pasted list; what follows the last one goes on.
            const last = typed.lastIndexOf(",");
            if (last < 0) onChange(tags, typed);
            else onChange(withTags(tags, typed.slice(0, last)), typed.slice(last + 1).trimStart());
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add();
            }
            if (event.key === "Backspace" && text === "" && tags.length > 0) {
              onChange(tags.slice(0, -1), "");
            }
          }}
          onBlur={add}
          autoCapitalize="none"
          autoComplete="off"
          placeholder={t("resume.addTag")}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={error === undefined ? undefined : `${id}-error`}
          className="h-9 min-w-0 flex-[1_1_8rem] bg-transparent px-1.5 type-input-mobile outline-none placeholder:text-muted-foreground md:h-control-xs md:type-ui md:font-normal"
        />
      </div>
    </PlainField>
  );
}
