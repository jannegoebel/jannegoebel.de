import { LANGUAGES, type Language, pathOf, slugify } from "@jg/content/plain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import {
  Check,
  ChevronLeft,
  EllipsisVertical,
  ExternalLink,
  EyeOff,
  History,
  LoaderCircle,
  Save,
  Settings,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  type ReactNode,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  discardDraftMutation,
  getPageQueryKey,
  listCollectionsQueryKey,
  listSubpagesQueryKey,
  publishPageMutation,
  removePagePreviousSlugMutation,
  saveDraftMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type {
  Collection,
  GetPageResponse,
  MissingField,
  Page,
  PageContent,
} from "@/lib/api/internal/types.gen.ts";
import { issuesOf } from "@/lib/content/collection-cache.ts";
import { useOpenOnWebsite } from "@/lib/content/open-on-website.ts";
import { type DraftBackup, draftBackup, sameContent } from "@/lib/content/page-draft.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { DeletePageDialog, UnpublishPageDialog } from "../page-dialogs.tsx";
import { PageStateBadge } from "../page-state-badge.tsx";
import { IncompleteDialog } from "./editor-dialogs.tsx";
import { fieldId, tabOf } from "./fields.ts";
import { findMissing } from "./missing.ts";
import { type FieldErrors, PageSettings, type SubpageMeta } from "./page-settings.tsx";
import { usePlaces } from "./places.ts";
import type { Block } from "@jg/blocks/schema";
import { BlockContext, type BlockFormContext } from "@/components/blocks/block-context.ts";
import { BlockList } from "@/components/blocks/block-list.tsx";

export type EditorTab = "content" | "settings";

/** Touch height below md, as every control of the design system. */
const BAR_BUTTON = "h-control-touch md:h-control-sm";
const BAR_ICON = "size-control-touch md:size-control-sm";

/** "Saved" as a toast only the first time in a visit; then the status in the bar says it. */
let savedToastShown = false;

/** The API's `page_incomplete` issues (`meta.teaser.en`, code = reason) as missing fields. */
function missingFromIssues(error: unknown): MissingField[] {
  return [...issuesOf(error)].map(([path, code]) => {
    const parts = path.split(".");
    const last = parts.at(-1) as Language;
    const language = LANGUAGES.includes(last) ? last : null;
    return {
      path: (language ? parts.slice(0, -1) : parts).join("."),
      language,
      reason: code as MissingField["reason"],
    };
  });
}

/**
 * A page (design system: PageSubpageContent, PageSubpageSettings, SaveStates): the bar with
 * state, saving and publishing, the tabs Content and Settings, and what guards unsaved work: a
 * question on leaving, a copy in this browser, and the revision against a second tab.
 */
export function PageEditor({
  collection,
  page,
  tab,
  onTab,
  onReload,
}: {
  collection: Collection;
  page: Page;
  tab: EditorTab;
  onTab: (tab: EditorTab) => void;
  /** Loads the page anew, after it was saved elsewhere. */
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const localized = useLocalized();
  const { date, recent } = useDateFormat();
  const { language, setLanguage } = useEditLanguage();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const openOnWebsite = useOpenOnWebsite();

  // The page as the API last answered, and the draft as it is being edited.
  const [saved, setSaved] = useState(page);
  const [draft, setDraft] = useState(page.draft);
  // Replacing the draft (discard, restore) mounts the forms anew, so none keeps an old text.
  const [resets, setResets] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [checked, setChecked] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [savedHere, setSavedHere] = useState(false);
  const [incomplete, setIncomplete] = useState<MissingField[]>([]);
  const [asking, setAsking] = useState<"discard" | "unpublish" | "delete" | null>(null);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  // What "Go to field" leads to, so forms open what hides it.
  const [reveal, setReveal] = useState<{ path: string } | null>(null);
  const [offer, setOffer] = useState<DraftBackup | null>(() => {
    const backup = draftBackup.read(page.id);
    return backup && !sameContent(backup.content, page.draft) ? backup : null;
  });

  const subpage = saved.kind === "subpage";
  const dirty = !sameContent(draft, saved.draft);
  const deferred = useDeferredValue(draft);
  const missing = useMemo(
    () => findMissing(saved.kind, collection.properties, deferred),
    [saved.kind, collection.properties, deferred],
  );
  // Missing translations show at once; empty required fields once publishing was tried.
  const shown = missing.filter((field) => field.reason === "translation" || checked);
  const places = usePlaces(collection.properties, draft);
  const title =
    localized(draft.meta.title).trim() || draft.meta.title.de || draft.meta.title.en || "–";

  const save = useMutation(saveDraftMutation());
  const publish = useMutation(publishPageMutation());
  const discard = useMutation(discardDraftMutation());
  const removePreviousSlug = useMutation(removePagePreviousSlugMutation());
  const busy = save.isPending || publish.isPending || discard.isPending;

  // The unsaved draft goes to this browser shortly after each change, and at once on leaving.
  const latest = useRef<DraftBackup | null>(null);
  useEffect(() => {
    if (!dirty) {
      latest.current = null;
      // A copy still waiting for its answer stays until it gets one.
      if (!offer) draftBackup.remove(page.id);
      return;
    }
    latest.current = { revision: saved.revision, at: new Date().toISOString(), content: draft };
    const timer = setTimeout(
      () => latest.current && draftBackup.write(page.id, latest.current),
      300,
    );
    return () => clearTimeout(timer);
  }, [draft, dirty, offer, saved.revision, page.id]);
  const flushBackup = () => latest.current && draftBackup.write(page.id, latest.current);
  useEffect(() => {
    const flush = () => latest.current && draftBackup.write(page.id, latest.current);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [page.id]);

  // Leaving asks while something is unsaved; switching tabs is no leaving.
  const guard = useRef({ dirty, off: false });
  useLayoutEffect(() => {
    guard.current.dirty = dirty;
  }, [dirty]);
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      guard.current.dirty && !guard.current.off && current.pathname !== next.pathname,
    enableBeforeUnload: () => guard.current.dirty && !guard.current.off,
    withResolver: true,
  });

  // "Go to field": once the tab shows it (and a form opened what hid it), the field gets the
  // focus; a field that never shows, e.g. a list, leaves it to the nearest thing around it.
  useEffect(() => {
    if (!focusTarget) return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const segments = focusTarget.split(".");
      let element = document.getElementById(fieldId(focusTarget));
      // Not there yet, or on a tab that is about to show; an editor may still load its code.
      const loading = document.querySelector('[data-slot="field-loading"]') !== null;
      if (!element?.checkVisibility() && (loading || tries++ < 10)) {
        frame = requestAnimationFrame(attempt);
        return;
      }
      while (!element && segments.length > 1) {
        segments.pop();
        element = document.getElementById(fieldId(segments.join(".")));
      }
      element?.scrollIntoView({ block: "center" });
      element?.focus({ preventScroll: true });
      setFocusTarget(null);
    };
    frame = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(frame);
  }, [focusTarget, tab]);

  const focusField = (path: string, open = true) => {
    if (open) setReveal({ path });
    setFocusTarget(path);
  };

  const goTo = (field: Pick<MissingField, "path" | "language">) => {
    setIncomplete([]);
    if (field.language) setLanguage(field.language);
    onTab(tabOf(field.path));
    focusField(field.path);
  };

  const answered = (next: Page) => {
    setSaved(next);
    queryClient.setQueryData<GetPageResponse>(getPageQueryKey({ path: { id: page.id } }), {
      ok: true,
      message: "",
      data: next,
    });
    if (subpage) {
      void queryClient.invalidateQueries({
        queryKey: listSubpagesQueryKey({ path: { id: collection.id } }),
      });
    }
  };

  const replaceDraft = (content: PageContent) => {
    setDraft(content);
    setErrors({});
    setResets((count) => count + 1);
  };

  const failed = (error: unknown) => {
    const code = errorCode(error);
    if (code === "page_conflict") {
      // The copy in this browser is what survives the reload, whatever another tab did to it.
      flushBackup();
      setConflict(true);
      return;
    }
    const next: FieldErrors = {};
    for (const [path, issue] of issuesOf(error)) {
      if (path.startsWith("content.")) next[path.slice("content.".length)] = issueText(issue);
    }
    setErrors(next);
    toast.error(translateError(code));
    const first = Object.keys(next)[0];
    if (first) {
      const parts = first.split(".");
      const last = parts.at(-1) as Language;
      goTo(
        LANGUAGES.includes(last)
          ? { path: parts.slice(0, -1).join("."), language: last }
          : { path: first, language: null },
      );
    }
  };

  async function saveDraft(): Promise<Page | null> {
    const sent = draft;
    try {
      const { data } = await save.mutateAsync({
        path: { id: page.id },
        body: { revision: saved.revision, content: sent },
      });
      answered(data);
      // What the API stored (trimmed texts), unless the draft changed meanwhile.
      setDraft((current) => (current === sent ? data.draft : current));
      setErrors({});
      setOffer(null);
      draftBackup.remove(page.id);
      setSavedHere(true);
      if (!savedToastShown) {
        savedToastShown = true;
        toast.success(t("pages.editor.savedToast"), {
          description: data.published
            ? t("pages.editor.savedText")
            : t("pages.editor.savedTextDraft"),
        });
      }
      return data;
    } catch (error) {
      failed(error);
      return null;
    }
  }

  async function publishPage() {
    setChecked(true);
    let current = saved;
    if (dirty) {
      const result = await saveDraft();
      if (!result) return;
      current = result;
    }
    if (current.missing.length > 0) {
      setIncomplete(current.missing);
      return;
    }
    try {
      const { data } = await publish.mutateAsync({
        path: { id: page.id },
        body: { revision: current.revision },
      });
      answered(data);
      toast.success(t("pages.editor.publishedToast"), {
        description: t("pages.editor.publishedText", { title }),
      });
    } catch (error) {
      if (errorCode(error) === "page_incomplete") setIncomplete(missingFromIssues(error));
      else failed(error);
    }
  }

  // Ctrl/Cmd + S saves, as in every editor.
  const saveShortcut = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    saveShortcut.current = () => {
      if (dirty && !busy && !conflict) void saveDraft();
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveShortcut.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onMeta = (change: Partial<SubpageMeta>) => {
    setDraft((current) => {
      const meta = { ...current.meta, ...change } as SubpageMeta;
      // A page never published keeps its slug from the title, until the slug is changed by hand.
      if (change.title && "slug" in current.meta && !saved.firstPublishedAt && !change.slug) {
        const before = current.meta as SubpageMeta;
        for (const each of LANGUAGES) {
          if (before.slug[each] === slugify(before.title[each])) {
            meta.slug = { ...meta.slug, [each]: slugify(change.title[each]) };
          }
        }
      }
      return { ...current, meta };
    });
    const keys = Object.keys(change).map((key) => `meta.${key}`);
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([path]) => !keys.some((key) => path.startsWith(key))),
      ),
    );
  };

  const onProperty = (id: string, value: unknown) => {
    setDraft((current) => {
      const { [id]: _, ...rest } = current.properties;
      return { ...current, properties: value === undefined ? rest : { ...rest, [id]: value } };
    });
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([path]) => !path.startsWith(`properties.${id}`)),
      ),
    );
  };

  /** Blocks changed: the API's problems at the touched path are stale (all of them on a move). */
  const onBlocks = (update: (blocks: Block[]) => Block[], touched: string) => {
    setDraft((current) => ({ ...current, blocks: update(current.blocks as Block[]) }));
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([path]) => !path.startsWith(touched))),
    );
  };

  const blockContext: BlockFormContext = {
    errors,
    shown,
    checked,
    definitions: subpage ? collection.properties : [],
    multiton: subpage,
    reveal,
    focus: focusField,
  };

  const restore = (backup: DraftBackup) => {
    // Values of properties that are gone since would only fail to save.
    const known = new Set(collection.properties.map(({ id }) => id));
    const properties = Object.fromEntries(
      Object.entries(backup.content.properties).filter(([id]) => known.has(id)),
    );
    replaceDraft({ ...backup.content, properties });
    setOffer(null);
  };

  const sitePath = (each: Language) =>
    "slug" in saved.draft.meta
      ? pathOf(each, collection.slug[each], saved.draft.meta.slug[each])
      : pathOf(each, collection.slug[each]);
  const viewOnWebsite = () =>
    openOnWebsite(sitePath(language), {
      live: saved.state === "published" && !dirty && collection.visible,
    });

  const translations = shown.filter((field) => field.reason === "translation");
  const missingLanguagesShown = new Set(translations.map((field) => field.language));
  const missingTitle =
    missingLanguagesShown.size > 1 ? "both" : missingLanguagesShown.has("de") ? "de" : "en";
  const dotOn = (each: EditorTab) => shown.some((field) => tabOf(field.path) === each);
  const shownState = dirty && saved.published ? "changed" : saved.state;

  return (
    <Tabs
      value={tab}
      onValueChange={(next) => onTab(next as EditorTab)}
      className="flex h-full min-h-0 flex-col gap-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {subpage && (
            <Link
              to="/collections/$id"
              params={{ id: collection.id }}
              aria-label={t("collections.backTo", { label: localized(collection.label) })}
              className={cn(
                "inline-flex shrink-0 items-center justify-center hover:bg-muted",
                BAR_ICON,
              )}
            >
              <ChevronLeft aria-hidden className="size-4" />
            </Link>
          )}
          <h1 className="min-w-0 truncate type-card-title md:type-page-title">{title}</h1>
          <PageStateBadge state={shownState} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveStatus dirty={dirty} saving={save.isPending} saved={savedHere} />
          <Button
            variant="ghost"
            size="sm"
            className={cn("hidden md:inline-flex", BAR_BUTTON)}
            onClick={viewOnWebsite}
          >
            <ExternalLink aria-hidden />
            {t("pages.viewOnWebsite")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={cn("hidden md:inline-flex", BAR_BUTTON)}
            disabled={!dirty || busy || conflict}
            onClick={() => void saveDraft()}
          >
            {t("pages.editor.save")}
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            className={cn("md:hidden", BAR_ICON)}
            aria-label={t("pages.editor.save")}
            disabled={!dirty || busy || conflict}
            onClick={() => void saveDraft()}
          >
            <Save aria-hidden />
          </Button>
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
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuItem className="md:hidden" onClick={viewOnWebsite}>
                <ExternalLink aria-hidden />
                {t("pages.viewOnWebsite")}
              </DropdownMenuItem>
              {!subpage && (
                <DropdownMenuItem
                  onClick={() =>
                    void navigate({
                      to: "/collections/$id/settings",
                      params: { id: collection.id },
                    })
                  }
                >
                  <Settings aria-hidden />
                  {t("pages.editor.collectionSettings")}
                </DropdownMenuItem>
              )}
              {saved.published && (
                <DropdownMenuItem disabled={busy} onClick={() => setAsking("discard")}>
                  <History aria-hidden />
                  {t("pages.editor.discard")}
                </DropdownMenuItem>
              )}
              {subpage && saved.published && (
                <DropdownMenuItem disabled={busy} onClick={() => setAsking("unpublish")}>
                  <EyeOff aria-hidden />
                  {t("pages.unpublish")}
                </DropdownMenuItem>
              )}
              {subpage && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={busy}
                    onClick={() => setAsking("delete")}
                  >
                    <Trash2 aria-hidden />
                    {t("pages.delete")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            size="sm"
            className={BAR_BUTTON}
            disabled={busy || conflict || (saved.state === "published" && !dirty)}
            onClick={() => void publishPage()}
          >
            {t("pages.editor.publish")}
          </Button>
        </div>
      </div>
      <div className="border-b px-4 pt-2">
        <TabsList variant="line" className="justify-start">
          {(["content", "settings"] as const).map((each) => (
            <TabsTrigger key={each} value={each} className="relative flex-none px-3">
              {t(`pages.editor.tabs.${each}`)}
              {dotOn(each) && <MissingDot />}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[80ch] flex-col gap-4 p-4 md:p-6">
          {conflict && (
            <ActionAlert
              variant="destructive"
              title={t("pages.editor.conflictTitle")}
              text={t("pages.editor.conflictText")}
            >
              <Button variant="outline" size="sm" className={BAR_BUTTON} onClick={onReload}>
                {t("pages.editor.reload")}
              </Button>
            </ActionAlert>
          )}
          {offer && (
            <ActionAlert
              variant="default"
              title={t("pages.editor.backupTitle", { time: recent(offer.at) })}
              text={
                offer.revision === saved.revision
                  ? t("pages.editor.backupText")
                  : t("pages.editor.backupOutdated")
              }
            >
              <Button
                variant="ghost"
                size="sm"
                className={BAR_BUTTON}
                onClick={() => {
                  draftBackup.remove(page.id);
                  setOffer(null);
                }}
              >
                {t("pages.editor.dropBackup")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className={BAR_BUTTON}
                onClick={() => restore(offer)}
              >
                {t("pages.editor.restore")}
              </Button>
            </ActionAlert>
          )}
          {translations.length > 0 && (
            <ActionAlert
              variant="warning"
              title={t(`pages.editor.missingTitle.${missingTitle}`)}
              text={t("pages.editor.missingText", {
                count: translations.length,
                places: [...new Set(translations.map(places.short))].join(", "),
              })}
            >
              <Button
                variant="outline"
                size="sm"
                className={BAR_BUTTON}
                onClick={() => translations[0] && goTo(translations[0])}
              >
                {t("pages.editor.toFirst")}
              </Button>
            </ActionAlert>
          )}
          {/* Stays while the other tab shows, with its open block, its undo and its uploads. */}
          <TabsContent value="content" keepMounted className="flex flex-col gap-4">
            <BlockContext value={blockContext}>
              <BlockList key={resets} blocks={draft.blocks as Block[]} onBlocks={onBlocks} />
            </BlockContext>
          </TabsContent>
          <TabsContent value="settings" className="flex flex-col gap-4">
            <PageSettings
              key={resets}
              collection={collection}
              content={draft}
              onMeta={onMeta}
              onProperty={onProperty}
              errors={errors}
              checked={checked}
              publishedSlug={
                saved.published && "slug" in saved.published.meta ? saved.published.meta.slug : null
              }
              previousSlugs={saved.previousSlugs}
              onRemovePreviousSlug={async (entryId) => {
                const { data } = await removePreviousSlug.mutateAsync({
                  path: { id: page.id, entryId },
                });
                setSaved((current) => ({ ...current, previousSlugs: data.previousSlugs }));
              }}
            />
          </TabsContent>
        </div>
      </div>

      <IncompleteDialog
        missing={incomplete}
        placeOf={places.long}
        onClose={() => setIncomplete([])}
        onGo={goTo}
      />
      <ActionDialog
        open={asking === "discard"}
        onOpenChange={(open) => !open && setAsking(null)}
        title={t("pages.editor.discardQuestion")}
        description={t("pages.editor.discardText", {
          date: saved.published ? date(saved.published.at) : "",
        })}
        action={t("pages.editor.discard")}
        destructive
        busy={discard.isPending}
        onAction={() =>
          discard.mutate(
            { path: { id: page.id } },
            {
              onSuccess: ({ data }) => {
                setAsking(null);
                answered(data);
                replaceDraft(data.draft);
                setOffer(null);
                draftBackup.remove(page.id);
                toast.success(t("pages.editor.discarded"));
              },
              onError: (failure) => {
                setAsking(null);
                failed(failure);
              },
            },
          )
        }
      />
      <UnpublishPageDialog
        page={asking === "unpublish" ? { id: page.id, title } : null}
        onClose={() => setAsking(null)}
        onDone={(next) => {
          setAsking(null);
          answered(next);
        }}
      />
      <DeletePageDialog
        page={asking === "delete" ? { id: page.id, title } : null}
        onClose={() => setAsking(null)}
        onDone={() => {
          guard.current.off = true;
          latest.current = null;
          draftBackup.remove(page.id);
          void queryClient.invalidateQueries({ queryKey: listCollectionsQueryKey() });
          void navigate({ to: "/collections/$id", params: { id: collection.id } });
        }}
      />
      <ActionDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => !open && blocker.reset?.()}
        title={t("pages.editor.leaveQuestion")}
        description={t("pages.editor.leaveText", { title })}
        action={t("pages.editor.leave")}
        destructive
        onAction={() => blocker.proceed?.()}
      />
    </Tabs>
  );
}

/** "Not saved" in `warning`, "Saving", or "Saved" with a check once saved here. */
function SaveStatus({ dirty, saving, saved }: { dirty: boolean; saving: boolean; saved: boolean }) {
  const { t } = useTranslation();
  let content: ReactNode = null;
  if (saving) {
    content = (
      <>
        <LoaderCircle aria-hidden className="size-3.5 animate-spin motion-reduce:animate-none" />
        <span className="sr-only sm:not-sr-only">{t("pages.editor.saving")}</span>
      </>
    );
  } else if (dirty) {
    content = (
      <span className="flex items-center gap-1.5 text-warning">
        <span aria-hidden className="size-1.5 rounded-full bg-warning" />
        <span className="sr-only sm:not-sr-only">{t("pages.editor.unsaved")}</span>
      </span>
    );
  } else if (saved) {
    content = (
      <>
        <Check aria-hidden className="size-3.5" />
        <span className="sr-only sm:not-sr-only">{t("pages.editor.saved")}</span>
      </>
    );
  }
  return (
    <span
      role="status"
      data-slot="save-status"
      className="flex items-center gap-1.5 text-muted-foreground"
    >
      {content}
    </span>
  );
}

/** The `warning` dot of something missing, as on the language tabs. */
function MissingDot() {
  const { t } = useTranslation();
  return (
    <>
      <span aria-hidden className="absolute top-1 right-0.5 size-1.5 rounded-full bg-warning" />
      <span className="sr-only">{t("localized.missingMark")}</span>
    </>
  );
}

/** An alert with its actions beside it from sm, below it on the phone. */
function ActionAlert({
  variant,
  title,
  text,
  children,
}: {
  variant: "default" | "warning" | "destructive";
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <Alert variant={variant} className="sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <TriangleAlert aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{text}</AlertDescription>
      <div className="col-start-2 mt-1 flex flex-wrap gap-2 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:mt-0 sm:self-center">
        {children}
      </div>
    </Alert>
  );
}
