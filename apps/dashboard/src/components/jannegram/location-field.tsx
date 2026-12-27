import { useQuery } from "@tanstack/react-query";
import { MapPin, Search, TriangleAlert } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { type FieldErrors, fieldId } from "@/components/pages/editor/fields.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { selectData } from "@/lib/api/client.ts";
import { searchLocationsOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Location } from "@/lib/api/internal/types.gen.ts";
import { usePlaceText } from "@/lib/i18n/places.ts";
import type { PlaceForm } from "@/lib/modules/landmark.ts";

/** The API searches from this many characters on, … */
const MIN_SEARCH = 3;
/** … and passes one search a second on, so it waits until someone stops typing. */
const PAUSE = 400;
const ACTION = "h-control-touch md:h-control-sm";
const ID = fieldId("location");

/**
 * A place (design system: LocationField): the chosen one, and below it the search with its hits
 * over the form. Without a hit, or without the search, coordinates take its place.
 */
export function LocationField({
  value,
  onChange,
  errors,
}: {
  value: PlaceForm;
  onChange: (change: Partial<PlaceForm>) => void;
  errors: FieldErrors;
}) {
  const { t } = useTranslation();
  const placeText = usePlaceText();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  /** What has the focus once it is there, because what had it is gone. */
  const next = useRef<string | null>(null);
  const typed = text.trim();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed), PAUSE);
    return () => clearTimeout(timer);
  }, [typed]);

  const found = useQuery({
    ...searchLocationsOptions({ query: { search } }),
    select: selectData,
    enabled: search.length >= MIN_SEARCH,
    staleTime: Number.POSITIVE_INFINITY,
    // The API waited already, and "Try again" is right there.
    retry: false,
    // The hits stay while someone types on, so the box keeps its height from key to key.
    placeholderData: (previous, query) => {
      const before = query?.queryKey[0].query.search ?? "";
      const related = search.startsWith(before) || before.startsWith(search);
      return search.length >= MIN_SEARCH && related ? previous : undefined;
    },
  });
  const down = found.isError;
  const view = down ? "down" : value.byHand ? "byHand" : "search";
  const { location } = value;
  const error = errors.location;

  useEffect(() => {
    // The search went away under the cursor.
    if (view === "down" && document.activeElement === document.body) next.current = `${ID}-retry`;
    if (next.current) document.getElementById(next.current)?.focus();
    next.current = null;
  }, [view]);

  const toSearch = () => {
    next.current = ID;
    onChange({ byHand: false });
  };

  const forget = () => {
    setText("");
    setSearch("");
  };

  async function retry() {
    next.current = ID;
    const { isSuccess } = await found.refetch();
    if (isSuccess) toSearch();
    else next.current = null;
  }

  const coordinates = (
    // The id leads "Go to field" to the first input.
    <div
      id={ID}
      tabIndex={-1}
      onFocus={(event) =>
        event.target === event.currentTarget && event.target.querySelector("input")?.focus()
      }
      className="grid grid-cols-2 items-start gap-2 outline-none"
    >
      {(["latitude", "longitude"] as const).map((axis) => {
        const path = `location.coordinates.${axis}`;
        const id = fieldId(path);
        const problem = errors[path];
        return (
          <PlainField key={axis} id={id} label={t(`locationField.${axis}`)} error={problem}>
            <Input
              id={id}
              value={value[axis]}
              onChange={(event) => {
                const change = { [axis]: event.target.value };
                const { latitude, longitude } = { ...value, ...change };
                // While the search is down, a place chosen before stays until these say otherwise.
                const byHand = view === "byHand" || (latitude + longitude).trim() !== "";
                onChange({ ...change, byHand });
              }}
              autoComplete="off"
              maxLength={24}
              aria-invalid={problem !== undefined || error !== undefined || undefined}
              aria-describedby={problem === undefined ? undefined : `${id}-error`}
              className={CONTROL}
            />
          </PlainField>
        );
      })}
    </div>
  );

  return (
    <PlainField id={ID} label={t("jannegram.location")} error={error}>
      <div className="flex flex-col gap-2">
        {location && !value.byHand && (
          <div data-slot="chosen-place" className="flex items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center bg-muted">
              <MapPin aria-hidden className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate type-ui">{placeText.title(location)}</span>
              <span className="block text-muted-foreground">{placeText.coordinates(location)}</span>
            </span>
          </div>
        )}
        {view === "down" && (
          <Alert variant="destructive" className="flex flex-wrap items-center gap-2">
            <TriangleAlert aria-hidden />
            <AlertTitle className="mr-auto">{t("locationField.errorTitle")}</AlertTitle>
            <Button
              id={`${ID}-retry`}
              variant="outline"
              size="sm"
              className={ACTION}
              onClick={() => void retry()}
            >
              {t("modules.retry")}
            </Button>
          </Alert>
        )}
        {view === "search" ? (
          <PlaceSearch
            text={text}
            onText={setText}
            hits={found.isPlaceholderData && found.data?.length === 0 ? undefined : found.data}
            // What is typed by now may lead elsewhere.
            stale={found.isPlaceholderData || typed !== search}
            invalid={error !== undefined}
            onChoose={(hit) => {
              forget();
              onChange({ location: hit, byHand: false });
            }}
            onByHand={() => {
              forget();
              next.current = ID;
              onChange({ byHand: true });
            }}
          />
        ) : (
          coordinates
        )}
        {view === "byHand" && (
          <Button
            variant="outline"
            size="sm"
            className={cn(ACTION, "self-start")}
            onClick={toSearch}
          >
            <Search aria-hidden />
            {t("locationField.search")}
          </Button>
        )}
      </div>
    </PlainField>
  );
}

/** The search as a combobox: the arrow keys go through the hits, Enter chooses, Escape closes. */
function PlaceSearch({
  text,
  onText,
  hits,
  stale,
  invalid,
  onChoose,
  onByHand,
}: {
  text: string;
  onText: (text: string) => void;
  /** Missing while the first ones load. */
  hits: Location[] | undefined;
  /** The hits belong to an earlier search. */
  stale: boolean;
  invalid: boolean;
  onChoose: (location: Location) => void;
  onByHand: () => void;
}) {
  const { t } = useTranslation();
  const placeText = usePlaceText();
  // With enough typed already, e.g. once the search works again, the hits show at once.
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const shown = open && text.trim().length >= MIN_SEARCH;
  const options = shown ? (hits ?? []) : [];
  const current = Math.min(active, options.length - 1);
  const listId = `${ID}-hits`;
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    if (shown) list.current?.children[current]?.scrollIntoView({ block: "nearest" });
  }, [shown, current]);

  function onKeyDown(event: KeyboardEvent) {
    // The form around it is not finished.
    if (event.key === "Enter") {
      event.preventDefault();
      const hit = options[current];
      if (hit && !stale && !event.nativeEvent.isComposing) onChoose(hit);
    }
    if (event.key === "Escape" && shown) {
      // The browser would empty the search as well.
      event.preventDefault();
      setOpen(false);
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!shown) setOpen(true);
      else if (options.length > 0) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((current + step + options.length) % options.length);
      }
    }
  }

  return (
    <div
      className="relative"
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
    >
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id={ID}
        type="search"
        role="combobox"
        value={text}
        onChange={(event) => {
          onText(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        spellCheck={false}
        maxLength={100}
        placeholder={t("locationField.search")}
        aria-label={t("locationField.search")}
        aria-expanded={shown}
        aria-controls={options.length > 0 ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={options.length > 0 ? optionId(current) : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${ID}-error` : undefined}
        className={cn(CONTROL, "pl-8 [&::-webkit-search-cancel-button]:hidden")}
      />
      {shown && (
        <div
          data-slot="place-hits"
          aria-busy={stale || undefined}
          // The focus stays in the search; Safari would close the box before the click.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-2 bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
        >
          {hits === undefined ? (
            <div aria-hidden className="flex flex-col gap-3 p-2.5">
              {["w-3/5", "w-2/5", "w-2/3"].map((width) => (
                <div key={width} className="flex items-center gap-2">
                  <Skeleton className="size-4" />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Skeleton className={cn("h-3", width)} />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : hits.length > 0 ? (
            <>
              <div
                ref={list}
                id={listId}
                role="listbox"
                aria-label={t("locationField.search")}
                className="max-h-96 overflow-y-auto"
              >
                {hits.map((hit, index) => (
                  <div
                    key={hit.providerId}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === current}
                    onMouseMove={() => setActive(index)}
                    onClick={() => onChoose(hit)}
                    className="flex min-h-control-touch cursor-default items-center gap-2 px-2.5 py-1 aria-selected:bg-accent aria-selected:text-accent-foreground"
                  >
                    <MapPin aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate type-ui">{hit.label}</span>
                      <span className="block truncate text-muted-foreground">
                        {placeText.address(hit)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              <p className="border-t px-2.5 py-1 text-muted-foreground">
                {t("locationField.source")}
              </p>
            </>
          ) : (
            <div className="flex flex-col items-start gap-2 p-2.5">
              <p role="status" className="text-muted-foreground">
                {t("locationField.noHits")}
              </p>
              <Button variant="outline" size="sm" className={ACTION} onClick={onByHand}>
                {t("locationField.byHand")}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
