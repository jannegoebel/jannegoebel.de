import { useQuery } from "@tanstack/react-query";
import { Search, TriangleAlert } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { selectData } from "@/lib/api/client.ts";
import { searchIconsOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Icon } from "@/lib/api/internal/types.gen.ts";
import { IconGraphic } from "./icon-graphic.tsx";
import { useSuggestedIcons } from "./use-suggested-icons.ts";

/** With fewer characters the API answers with the suggested icons. */
const MIN_SEARCH = 2;
/** The search follows this long after the last key. */
const PAUSE = 200;
const SETS: readonly Icon["set"][] = ["simple-icons", "lucide", "custom"];
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-control-touch),1fr))] gap-1";

const same = (a: Icon | null, b: Icon) => a?.set === b.set && a.name === b.name;

/**
 * An icon of Simple Icons, Lucide or our own (design system: IconPicker): the chosen one, a
 * search over the API, and the hits of each set. The arrow keys go through them all, Enter
 * chooses.
 */
export function IconPicker({
  id,
  labelledBy,
  value,
  onChange,
  invalid = false,
  describedBy,
}: {
  /** The search, which gets the focus. */
  id: string;
  labelledBy: string;
  value: Icon | null;
  onChange: (icon: Icon) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), PAUSE);
    return () => clearTimeout(timer);
  }, [text]);
  const searching = search.length >= MIN_SEARCH;
  const suggested = useSuggestedIcons();
  const found = useQuery({
    ...searchIconsOptions({ query: { search } }),
    select: selectData,
    enabled: searching,
    staleTime: Number.POSITIVE_INFINITY,
    // The hits stay while the next ones load, so the box keeps its height from key to key.
    placeholderData: (previous) => previous,
  });
  const shown = searching ? found : suggested;
  const groups = searching
    ? SETS.map((set) => ({
        label: t(`iconPicker.groups.${set}`),
        icons: shown.data?.filter((icon) => icon.set === set) ?? [],
      })).filter(({ icons }) => icons.length > 0)
    : [{ label: t("iconPicker.suggested"), icons: shown.data ?? [] }];
  const all = groups.flatMap(({ icons }) => icons);
  // One of them is in the tab order: the chosen one, or the first.
  const entry = all.find((icon) => same(value, icon)) ?? all[0];

  /** The arrow keys, over the sets and by rows as they are on the screen. */
  function onKeyDown(event: KeyboardEvent) {
    const cells = [...(results.current?.querySelectorAll<HTMLElement>("[role=option]") ?? [])];
    const from = cells.indexOf(document.activeElement as HTMLElement);
    if (from < 0) return;
    const { left, top } = cells[from]!.getBoundingClientRect();
    const inColumn = (cell: HTMLElement) => {
      const box = cell.getBoundingClientRect();
      return Math.abs(box.left - left) < box.width / 2 && Math.abs(box.top - top) > 1;
    };
    const targets: Record<string, HTMLElement | undefined> = {
      ArrowRight: cells[from + 1],
      ArrowLeft: cells[from - 1],
      ArrowDown: cells.slice(from).find(inColumn),
      ArrowUp: cells.slice(0, from).findLast(inColumn),
      Home: cells[0],
      End: cells.at(-1),
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    if (event.key === "ArrowUp" && !targets.ArrowUp) document.getElementById(id)?.focus();
    else targets[event.key]?.focus();
  }

  return (
    <div role="group" aria-labelledby={labelledBy} className="flex flex-col gap-2">
      <div data-slot="chosen-icon" className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center bg-muted">
          {value && <IconGraphic icon={value} />}
        </span>
        {value ? (
          <span className="min-w-0 truncate">
            <span className="font-medium">{value.title}</span>{" "}
            <span className="text-muted-foreground">{t(`iconPicker.sets.${value.set}`)}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">{t("iconPicker.none")}</span>
        )}
      </div>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={id}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // It searches by itself, and the form around it is not finished.
            if (event.key === "Enter") event.preventDefault();
            if (event.key === "ArrowDown") {
              event.preventDefault();
              results.current?.querySelector<HTMLElement>("[role=option]")?.focus();
            }
          }}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={60}
          placeholder={t("iconPicker.search")}
          aria-label={t("iconPicker.search")}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(CONTROL, "pl-8 [&::-webkit-search-cancel-button]:hidden")}
        />
      </div>
      {shown.data ? (
        all.length > 0 ? (
          <div
            ref={results}
            onKeyDown={onKeyDown}
            aria-busy={shown.isPlaceholderData || undefined}
            className="flex max-h-64 flex-col gap-2 overflow-y-auto p-0.5"
          >
            {groups.map(({ label, icons }) => (
              <div key={label} className="flex flex-col gap-2">
                <p aria-hidden className="text-muted-foreground">
                  {label}
                </p>
                <div role="listbox" aria-label={label} className={GRID}>
                  {icons.map((icon) => (
                    <button
                      key={`${icon.set}:${icon.name}`}
                      type="button"
                      role="option"
                      aria-selected={same(value, icon)}
                      tabIndex={entry && same(entry, icon) ? 0 : -1}
                      title={icon.title}
                      aria-label={t("iconPicker.icon", {
                        title: icon.title,
                        set: t(`iconPicker.sets.${icon.set}`),
                      })}
                      onClick={() => onChange(icon)}
                      className="grid aspect-square place-items-center border border-border outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring aria-selected:border-primary aria-selected:ring-1 aria-selected:ring-primary aria-selected:focus-visible:ring-2 aria-selected:focus-visible:ring-ring"
                    >
                      <IconGraphic icon={icon} className="size-5" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p role="status" className="border border-dashed border-input p-3 text-muted-foreground">
            {t("iconPicker.noHits", { search })}
          </p>
        )
      ) : shown.isError ? (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden />
          <AlertTitle>{t("iconPicker.errorTitle")}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <p>{t("iconPicker.errorText")}</p>
            <Button
              variant="outline"
              size="sm"
              className="h-control-touch md:h-control-sm"
              onClick={() => void shown.refetch()}
            >
              {t("modules.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div aria-hidden className={GRID}>
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="aspect-square" />
          ))}
        </div>
      )}
    </div>
  );
}
