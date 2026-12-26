import { LANGUAGES, type Language, pathOf, slugify } from "@jg/content/plain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import {
  ChevronLeft,
  CircleAlert,
  EllipsisVertical,
  EyeOff,
  History,
  Settings,
  Trash2,
  RefreshCw,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import {
  lazy,
  type ReactNode,
  Suspense,
  useDeferredValue,
  useEffect,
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
  listVersionsQueryKey,
  publishPageMutation,
  removePagePreviousSlugMutation,
  restoreVersionMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type {
  Collection,
  GetPageResponse,
  MissingField,
  Page,
  PageContent,
} from "@/lib/api/internal/types.gen.ts";
import type { SaveProblem } from "@/lib/content/autosave.ts";
import { issuesOf } from "@/lib/content/collection-cache.ts";
import { useOpenOnWebsite } from "@/lib/content/open-on-website.ts";
import type { DraftBackup } from "@/lib/content/page-draft.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { useWide } from "@/lib/use-wide.ts";
import { DeletePageDialog, UnpublishPageDialog } from "../page-dialogs.tsx";
import { PageStateBadge } from "../page-state-badge.tsx";
import { asStored } from "./draft-check.ts";
import { IncompleteDialog } from "./editor-dialogs.tsx";
import { fieldId, tabOf } from "./fields.ts";
import { findMissing } from "./missing.ts";
import { type FieldErrors, PageSettings, type SubpageMeta } from "./page-settings.tsx";
import { usePlaces } from "./places.ts";
import { SaveStatus } from "./save-status.tsx";
import { useAutosave } from "./use-autosave.ts";
import { useDraftBackup } from "./use-draft-backup.ts";
import { useVersion } from "./use-versions.ts";
import { VersionList, VersionStrip } from "./versions.tsx";
import type { Block } from "@jg/blocks/schema";
import { BlockContext, type BlockFormContext } from "@/components/blocks/block-context.ts";
import { BlockList } from "@/components/blocks/block-list.tsx";
import { pathOf as blockPath, placeOf } from "@/components/blocks/block-tree.ts";

/** Brings the website's renderers and Markdown with it, so narrow windows load it with its tab. */
const PagePreview = lazy(() =>
  import("@/components/preview/page-preview.tsx").then((module) => ({
    default: module.PagePreview,
  })),
);

/** Below md the preview is a tab; from there on it stands beside the others. */
export type EditorTab = "content" | "settings" | "preview";

/** The versions are open, with one to look at or with the draft; null while they are not. */
export type OpenVersions = { id: string | null } | null;

/** Touch height below md, as every control of the design system. */
const BAR_BUTTON = "h-control-touch md:h-control-sm";
const BAR_ICON = "size-control-touch md:size-control-sm";

const EDIT_TABS = ["content", "settings"] as const;
const ALL_TABS = [...EDIT_TABS, "preview"] as const;

/** Leaving waits this long for the last save, then it asks. */
const LEAVE_TIMEOUT = 5_000;

/** `meta.slug.de` as field and language. */
function fieldOf(path: string): Pick<MissingField, "path" | "language"> {
  const parts = path.split(".");
  const last = parts.at(-1) as Language;
  return LANGUAGES.includes(last)
    ? { path: parts.slice(0, -1).join("."), language: last }
    : { path, language: null };
}

/** The API's `page_incomplete` issues (`meta.teaser.en`, code = reason) as missing fields. */
function missingFromIssues(error: unknown): MissingField[] {
  return [...issuesOf(error)].map(([path, code]) => ({
    ...fieldOf(path),
    reason: code as MissingField["reason"],
  }));
}

/**
 * A page (design system: PageEditor, PageEditorPreview, SaveStates): the bar with its state and
 * publishing, the tabs Content and Settings or the versions instead (PageVersions), and the live
 * preview. It saves by itself (`useAutosave`); what
 * cannot be saved stays in this browser (`useDraftBackup`), and only then leaving asks.
 */
export function PageEditor({
  collection,
  page,
  tab: wantedTab,
  onTab,
  versions,
  onVersions,
  onReload,
}: {
  collection: Collection;
  page: Page;
  tab: EditorTab;
  /** Chooses a tab; the versions close. */
  onTab: (tab: EditorTab) => void;
  versions: OpenVersions;
  /** `step` when it is a screen of its own that "back" of the browser should leave. */
  onVersions: (versions: OpenVersions, step?: boolean) => void;
  /** Loads the page anew, after it was saved elsewhere. */
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const localized = useLocalized();
  const { date, dateTime, recent } = useDateFormat();
  const { language, setLanguage } = useEditLanguage();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const openOnWebsite = useOpenOnWebsite();
  const wide = useWide();
  const tab = wide && wantedTab === "preview" ? "content" : wantedTab;

  const [draft, setDraft] = useState(page.draft);
  // Replacing the draft (discard, restore) mounts the forms anew, so none keeps an old text.
  const [resets, setResets] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [checked, setChecked] = useState(false);
  const [incomplete, setIncomplete] = useState<MissingField[]>([]);
  // Discarding, restoring, unpublishing and deleting hold saving back while they ask, …
  const [asking, setAsking] = useState<"discard" | "restore" | "unpublish" | "delete" | null>(null);
  // … and wait for a save that is on its way.
  const [held, setHeld] = useState(false);
  const [publishing, setPublishing] = useState(false);
  // Why it is not saved: opened by hand, or by what had to save first.
  const [explaining, setExplaining] = useState(false);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  // The block whose form is open; the preview outlines it.
  const [openBlock, setOpenBlock] = useState<string | null>(null);
  // What "Go to field" leads to, so forms open what hides it.
  const [reveal, setReveal] = useState<{ path: string } | null>(null);

  const answered = (next: Page) => {
    queryClient.setQueryData<GetPageResponse>(getPageQueryKey({ path: { id: page.id } }), {
      ok: true,
      message: "",
      data: next,
    });
    if (next.kind === "subpage") {
      void queryClient.invalidateQueries({
        queryKey: listSubpagesQueryKey({ path: { id: collection.id } }),
      });
    }
  };
  const { autosave, status, dirty, saved } = useAutosave({
    page,
    definitions: collection.properties,
    draft,
    onSaved: (next) => {
      setErrors({});
      setExplaining(false);
      answered(next);
    },
    onInvalid: (problems) =>
      setErrors(Object.fromEntries(problems.map(({ path, code }) => [path, issueText(code)]))),
  });
  const conflict = status.kind === "conflict";
  const backup = useDraftBackup({
    page,
    draft,
    dirty,
    revision: saved.revision,
    asStored: (content) => asStored(page.kind, collection.properties, content),
  });
  const { offer } = backup;

  const subpage = saved.kind === "subpage";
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

  const publish = useMutation(publishPageMutation());
  const discard = useMutation(discardDraftMutation());
  const restoreVersion = useMutation(restoreVersionMutation());
  const removePreviousSlug = useMutation(removePagePreviousSlugMutation());
  const busy = publishing || discard.isPending || restoreVersion.isPending;

  const versionId = versions?.id ?? null;
  const version = useVersion(page.id, versionId);
  // What was pressed may be gone with its pane; the focus goes on where the next one begins.
  const versionsTitle = useRef<HTMLHeadingElement>(null);
  const versionsButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const shownVersions = useRef(versions);
  useEffect(() => {
    const before = shownVersions.current;
    shownVersions.current = versions;
    if (before?.id === versions?.id && !before === !versions) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const target = versions ? versionsTitle : wide ? versionsButton : menuButton;
    target.current?.focus();
  }, [versions, wide]);

  // Leaving saves first and asks only if that does not work; switching tabs is no leaving.
  const gone = useRef(false);
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (gone.current || current.pathname === next.pathname) return false;
      const saving = autosave.flush();
      const late = new Promise<null>((resolve) => setTimeout(resolve, LEAVE_TIMEOUT, null));
      if (await Promise.race([saving, late])) return false;
      // Signed out: the way to the sign-in is no question, the copy in this browser waits.
      const { status: now } = autosave.state();
      return !(now.kind === "failed" && now.code === "unauthorized");
    },
    // Closing the tab cannot wait: the browser asks, and meanwhile it is saved.
    enableBeforeUnload: () => {
      const { dirty: open } = autosave.state();
      if (!open || gone.current) return false;
      void autosave.flush();
      return true;
    },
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
      // A form that is higher than its pane starts at the top.
      const tall = (element?.offsetHeight ?? 0) > window.innerHeight / 2;
      element?.scrollIntoView({ block: tall ? "start" : "center" });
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

  const replaceDraft = (content: PageContent) => {
    setDraft(content);
    setErrors({});
    setResets((count) => count + 1);
    setOpenBlock(null);
  };

  /** What else changes the page: a conflict stops the editor, anything else is told. */
  const failed = (error: unknown) => {
    if (errorCode(error) === "page_conflict") autosave.conflict();
    else toast.error(translateError(errorCode(error)));
  };

  /** Asks while nothing is saved, so the answer works on what is there. */
  const ask = (what: NonNullable<typeof asking>) => {
    setAsking(what);
    setHeld(false);
    void autosave.hold().then(() => setHeld(true));
  };
  const asked = () => {
    setAsking(null);
    autosave.release();
  };

  /** Saves what is open; without success it says why. */
  async function saveNow(): Promise<Page | null> {
    const result = await autosave.flush();
    if (!result) setExplaining(true);
    return result;
  }

  async function publishPage() {
    setChecked(true);
    setPublishing(true);
    try {
      const current = await saveNow();
      if (!current) return;
      if (current.missing.length > 0) {
        setIncomplete(current.missing);
        return;
      }
      await autosave.hold();
      const { data } = await publish.mutateAsync({
        path: { id: page.id },
        body: { revision: current.revision },
      });
      autosave.rebase(data);
      answered(data);
      void queryClient.invalidateQueries({
        queryKey: listVersionsQueryKey({ path: { id: page.id } }),
      });
      toast.success(t("pages.editor.publishedToast"), {
        description: t("pages.editor.publishedText", { title }),
      });
    } catch (error) {
      if (errorCode(error) === "page_incomplete") setIncomplete(missingFromIssues(error));
      else failed(error);
    } finally {
      autosave.release();
      setPublishing(false);
    }
  }

  // Ctrl/Cmd + S saves at once, as in every editor.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void autosave.flush();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [autosave]);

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

  /** A click in the preview opens the block's form. */
  const openFromPreview = (id: string) => {
    const blocks = draft.blocks as Block[];
    const place = placeOf(blocks, id);
    if (place) goTo({ path: blockPath(blocks, place), language: null });
  };

  const restore = ({ content }: DraftBackup) => {
    // Values of properties that are gone since would only fail to save.
    const known = new Set(collection.properties.map(({ id }) => id));
    const properties = Object.fromEntries(
      Object.entries(content.properties).filter(([id]) => known.has(id)),
    );
    replaceDraft({ ...content, properties });
    backup.settle();
  };

  const sitePath = ({ draft: { meta } }: Page) =>
    "slug" in meta
      ? pathOf(language, collection.slug[language], meta.slug[language])
      : pathOf(language, collection.slug[language]);
  const viewOnWebsite = () =>
    void openOnWebsite(sitePath(saved), {
      live: saved.state === "published" && !dirty && collection.visible,
      prepare: async () => {
        const current = await saveNow();
        return current && sitePath(current);
      },
    });

  /** Loads the page anew; what is not saved here is offered again after that. */
  const reload = () => {
    backup.flush();
    onReload();
  };
  const describe = ({ path, code }: SaveProblem) => {
    const place = places.long({ ...fieldOf(path), reason: "translation" });
    return `${place}: ${issueText(code)}`;
  };

  const translations = shown.filter((field) => field.reason === "translation");
  const missingLanguagesShown = new Set(translations.map((field) => field.language));
  const missingTitle =
    missingLanguagesShown.size > 1 ? "both" : missingLanguagesShown.has("de") ? "de" : "en";
  const dotOn = (each: EditorTab) => shown.some((field) => tabOf(field.path) === each);
  const shownState = dirty && saved.published ? "changed" : saved.state;

  const chooseVersion = (id: string | null) => {
    // Narrow, the draft is the editor itself; a version is a screen after the list.
    if (wide) onVersions({ id });
    else onVersions(id === null ? null : { id }, true);
  };
  const preview = (
    <Suspense fallback={<div className="h-full bg-muted" />}>
      {versionId === null ? (
        <PagePreview
          collection={collection}
          content={deferred}
          firstPublishedAt={saved.firstPublishedAt}
          marked={LANGUAGES.filter((each) => shown.some((field) => field.language === each))}
          selected={openBlock}
          onSelect={openFromPreview}
          onView={viewOnWebsite}
        />
      ) : (
        // To look at only: no block to choose, and the website cannot show it.
        <PagePreview
          collection={collection}
          content={version.data?.content ?? null}
          firstPublishedAt={saved.firstPublishedAt}
          marked={[]}
          selected={null}
          onSelect={() => {}}
          strip={
            <VersionStrip
              version={version}
              busy={busy}
              onRestore={() => {
                restoreVersion.reset();
                ask("restore");
              }}
              onBack={() => onVersions(null)}
            />
          }
        />
      )}
    </Suspense>
  );
  const previewPane = (
    <section
      aria-label={t("pages.preview.title")}
      className="row-start-2 min-h-0 min-w-0 md:col-start-2 md:row-span-2 md:row-start-1"
    >
      {preview}
    </section>
  );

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
          <h1 className="min-w-0 truncate type-card-title">{title}</h1>
          <PageStateBadge state={shownState} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveStatus
            status={status}
            describe={describe}
            explaining={explaining}
            onExplaining={setExplaining}
            onRetry={() => void autosave.flush()}
            onGo={({ path }) => goTo(fieldOf(path))}
            onReload={reload}
          />
          <Button
            ref={versionsButton}
            variant="ghost"
            size="sm"
            className={cn("hidden md:inline-flex", versions && "bg-muted")}
            aria-pressed={versions !== null}
            onClick={() => (versions ? onVersions(null) : onVersions({ id: null }, true))}
          >
            <History aria-hidden />
            {t("pages.versions.title")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={menuButton}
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
              {!wide && (
                <DropdownMenuItem onClick={() => onVersions({ id: null }, true)}>
                  <History aria-hidden />
                  {t("pages.versions.title")}
                </DropdownMenuItem>
              )}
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
                <DropdownMenuItem disabled={busy} onClick={() => ask("discard")}>
                  <Undo2 aria-hidden />
                  {t("pages.editor.discard")}
                </DropdownMenuItem>
              )}
              {subpage && saved.published && (
                <DropdownMenuItem disabled={busy} onClick={() => ask("unpublish")}>
                  <EyeOff aria-hidden />
                  {t("pages.unpublish")}
                </DropdownMenuItem>
              )}
              {subpage && (
                <>
                  {saved.published && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={busy}
                    onClick={() => ask("delete")}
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
            // It would publish the draft, not the version one is looking at.
            disabled={
              busy || conflict || versionId !== null || (saved.state === "published" && !dirty)
            }
            onClick={() => void publishPage()}
          >
            {t("pages.editor.publish")}
          </Button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[var(--spacing-editor-pane)_minmax(0,1fr)] 4xl:grid-cols-[36rem_minmax(0,1fr)]">
        {versions && (
          <div className="col-start-1 row-start-1 flex min-h-11 items-center gap-2 border-b px-2 py-1 md:border-r">
            <Button
              variant="ghost"
              size="icon-sm"
              className={BAR_ICON}
              aria-label={t(
                versionId !== null && !wide ? "pages.versions.backToList" : "pages.versions.close",
              )}
              onClick={() => onVersions(versionId !== null && !wide ? { id: null } : null)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <h2 ref={versionsTitle} tabIndex={-1} className="type-card-title outline-none">
              {t("pages.versions.title")}
            </h2>
          </div>
        )}
        {versions && (wide || versionId === null) && (
          <div className="relative col-start-1 row-start-2 min-h-0 overflow-y-auto md:border-r">
            <div className="mx-auto flex w-full max-w-[80ch] flex-col gap-4 p-4">
              <VersionList
                page={saved}
                state={shownState}
                chosen={versionId}
                onChoose={chooseVersion}
              />
            </div>
          </div>
        )}
        {/* Only hidden while the versions show: tabs and forms keep their state and uploads. */}
        <div className={cn("border-b px-4 pt-2 md:border-r", versions && "hidden")}>
          <TabsList variant="line" className="justify-start">
            {(wide ? EDIT_TABS : ALL_TABS).map((each) => (
              <TabsTrigger key={each} value={each} className="relative flex-none px-3">
                {t(`pages.editor.tabs.${each}`)}
                {dotOn(each) && <MissingDot />}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {/* `relative` keeps hidden inputs inside, as in the shell. */}
        <div
          className={cn(
            "relative min-h-0 overflow-y-auto md:border-r",
            (versions || tab === "preview") && "hidden",
          )}
        >
          <div className="@container mx-auto flex w-full max-w-[80ch] flex-col gap-4 p-4">
            {conflict && (
              <ActionAlert
                variant="destructive"
                icon={<CircleAlert aria-hidden />}
                title={t("pages.editor.conflictTitle")}
                text={t("pages.editor.conflictText")}
              >
                <Button variant="outline" size="sm" className={BAR_BUTTON} onClick={reload}>
                  <RefreshCw aria-hidden />
                  {t("pages.editor.reload")}
                </Button>
              </ActionAlert>
            )}
            {offer && (
              <ActionAlert
                variant="default"
                icon={<History aria-hidden />}
                title={t("pages.editor.backupTitle", { time: recent(offer.at) })}
                text={
                  backup.outdated ? t("pages.editor.backupOutdated") : t("pages.editor.backupText")
                }
              >
                <Button
                  variant="outline"
                  size="sm"
                  className={BAR_BUTTON}
                  onClick={() => restore(offer)}
                >
                  {t("pages.editor.restore")}
                </Button>
                <Button variant="ghost" size="sm" className={BAR_BUTTON} onClick={backup.settle}>
                  {t("pages.editor.dropBackup")}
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
                <BlockList
                  key={resets}
                  blocks={draft.blocks as Block[]}
                  onBlocks={onBlocks}
                  open={openBlock}
                  onOpen={setOpenBlock}
                />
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
                  saved.published && "slug" in saved.published.meta
                    ? saved.published.meta.slug
                    : null
                }
                previousSlugs={saved.previousSlugs}
                onRemovePreviousSlug={async (entryId) => {
                  const { data } = await removePreviousSlug.mutateAsync({
                    path: { id: page.id, entryId },
                  });
                  const { saved: now } = autosave.state();
                  autosave.rebase({ ...now, previousSlugs: data.previousSlugs });
                }}
              />
            </TabsContent>
          </div>
        </div>
        {wide || versionId !== null
          ? previewPane
          : !versions && (
              <TabsContent value="preview" className="min-h-0 min-w-0">
                {preview}
              </TabsContent>
            )}
      </div>

      <IncompleteDialog
        missing={incomplete}
        placeOf={places.long}
        onClose={() => setIncomplete([])}
        onGo={goTo}
      />
      <ActionDialog
        open={asking === "discard"}
        onOpenChange={(open) => !open && asked()}
        title={t("pages.editor.discardQuestion")}
        description={t("pages.editor.discardText", {
          date: saved.published ? date(saved.published.at) : "",
        })}
        action={t("pages.editor.discard")}
        destructive
        busy={!held || discard.isPending}
        onAction={() =>
          discard.mutate(
            { path: { id: page.id } },
            {
              onSuccess: ({ data }) => {
                autosave.rebase(data, data.draft);
                asked();
                answered(data);
                replaceDraft(data.draft);
                backup.settle();
                toast.success(t("pages.editor.discarded"));
              },
              onError: (failure) => {
                asked();
                failed(failure);
              },
            },
          )
        }
      />
      <ActionDialog
        open={asking === "restore"}
        onOpenChange={(open) => !open && asked()}
        title={t("pages.versions.restoreQuestion")}
        description={[
          t("pages.versions.restoreReplaces", {
            date: version.data ? dateTime(version.data.at) : "",
          }),
          shownState !== "published" && t("pages.versions.restoreLoses"),
          subpage
            ? t("pages.versions.restoreAddress", { path: sitePath(saved) })
            : t("pages.versions.restoreLater"),
        ]
          .filter(Boolean)
          .join(" ")}
        action={t("pages.versions.restore")}
        // Once restored, the button that asked is gone with the versions.
        finalFocus={() => !restoreVersion.isSuccess || (wide ? versionsButton : menuButton).current}
        busy={!held || restoreVersion.isPending || !version.data}
        onAction={() => {
          const { data: chosen } = version;
          if (!chosen) return;
          restoreVersion.mutate(
            { path: { id: page.id, versionId: chosen.id } },
            {
              onSuccess: ({ data }) => {
                autosave.rebase(data, data.draft);
                asked();
                answered(data);
                replaceDraft(data.draft);
                backup.settle();
                onVersions(null);
                toast.success(t("pages.versions.restored", { date: dateTime(chosen.at) }));
              },
              onError: (failure) => {
                asked();
                failed(failure);
              },
            },
          );
        }}
      />
      <UnpublishPageDialog
        page={asking === "unpublish" ? { id: page.id, title } : null}
        waiting={!held}
        onClose={asked}
        onDone={(next) => {
          autosave.rebase(next);
          asked();
          answered(next);
        }}
      />
      <DeletePageDialog
        page={asking === "delete" ? { id: page.id, title } : null}
        waiting={!held}
        onClose={asked}
        onDone={() => {
          gone.current = true;
          backup.forget();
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

/** An alert with its actions beside it, or below it where the pane is narrow. */
function ActionAlert({
  variant,
  icon = <TriangleAlert aria-hidden />,
  title,
  text,
  children,
}: {
  variant: "default" | "warning" | "destructive";
  icon?: ReactNode;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <Alert variant={variant} className="@lg:grid-cols-[auto_minmax(0,1fr)_auto]">
      {icon}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{text}</AlertDescription>
      <div className="col-start-2 mt-1 flex flex-wrap gap-2 @lg:col-start-3 @lg:row-span-2 @lg:row-start-1 @lg:mt-0 @lg:self-center">
        {children}
      </div>
    </Alert>
  );
}
