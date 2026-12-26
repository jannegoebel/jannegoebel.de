import {
  dayOf,
  type LegalContent,
  LegalContentSchema,
  type MissingLegalText,
  missingLegalTexts,
} from "@jg/content";
import { modulePath, MODULES } from "@jg/content/plain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, EllipsisVertical, History, Undo2 } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { EditorBar } from "@/components/content/editor-bar.tsx";
import { LeaveDialog } from "@/components/form/leave-dialog.tsx";
import { MarkdownField } from "@/components/form/markdown-field.tsx";
import { BackupAlert, ConflictAlert } from "@/components/pages/editor/editor-alerts.tsx";
import { IncompleteDialog } from "@/components/pages/editor/editor-dialogs.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import {
  BAR_BUTTON,
  BAR_ICON,
  EDITOR_GRID,
  type OpenVersions,
  PREVIEW_PANE,
} from "@/components/pages/editor/layout.ts";
import { SaveStatus } from "@/components/pages/editor/save-status.tsx";
import { useDraftBackup } from "@/components/pages/editor/use-draft-backup.ts";
import { useFieldFocus } from "@/components/pages/editor/use-field-focus.ts";
import { useHeldQuestion } from "@/components/pages/editor/use-held-question.ts";
import { useLeaveSaved } from "@/components/pages/editor/use-leave-saved.ts";
import { useVersionsFocus } from "@/components/pages/editor/use-versions-focus.ts";
import { VersionsHeader, VersionStrip } from "@/components/pages/editor/versions.tsx";
import { PageStateBadge } from "@/components/pages/page-state-badge.tsx";
import { PreviewCode } from "@/components/preview/preview-code.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getLegalPageQueryKey,
  listLegalPagesQueryKey,
  listLegalPageVersionsQueryKey,
  publishLegalPageMutation,
  saveLegalPageDraftMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import {
  discardLegalPageDraft,
  getLegalPage,
  restoreLegalPageVersion,
} from "@/lib/api/internal/sdk.gen.ts";
import type {
  GetLegalPageResponse,
  LegalPage,
  LegalVersion,
} from "@/lib/api/internal/types.gen.ts";
import { isConflict, type SaveProblem } from "@/lib/content/autosave.ts";
import { useOpenOnWebsite } from "@/lib/content/open-on-website.ts";
import { sameContent } from "@/lib/content/page-draft.ts";
import { SAVE_TIMEOUT, useDraftAutosave } from "@/lib/content/use-draft-autosave.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useSaveShortcut } from "@/lib/form/use-manual-save.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { useWide } from "@/lib/use-wide.ts";
import { LegalPublishDialog } from "./publish-dialog.tsx";
import { LegalVersionList } from "./legal-versions.tsx";
import { useLegalVersion, useLegalVersions } from "./use-legal-pages.ts";

/** Below md the preview is a tab; from there on it stands beside the text. */
export type LegalTab = "text" | "preview";
const TABS = ["text", "preview"] as const;

/** The one field; its problems have the language as their path (`de`), as the API names them. */
const FIELD = "text";

/** What the API would refuse: only a text that is too long. */
function draftProblems(content: LegalContent): SaveProblem[] {
  const parsed = LegalContentSchema.safeParse(content);
  if (parsed.success) return [];
  return parsed.error.issues.map(({ path, code }) => ({ path: path.join("."), code }));
}

/**
 * A legal text (design system: PageLegalEditor): the page editor without blocks, title and
 * settings. It saves by itself; "Publish" asks for the day it is as of and makes a version that
 * never changes.
 */
export function LegalEditor({
  page,
  tab: wantedTab,
  onTab,
  versions,
  onVersions,
  onReload,
}: {
  page: LegalPage;
  tab: LegalTab;
  /** Chooses a tab; the versions close. */
  onTab: (tab: LegalTab) => void;
  versions: OpenVersions;
  /** `step` when it is a screen of its own that "back" of the browser should leave. */
  onVersions: (versions: OpenVersions, step?: boolean) => void;
  /** Loads the text anew, after it was saved elsewhere. */
  onReload: () => void;
}) {
  const { key } = page;
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const localized = useLocalized();
  const { day: formatDay } = useDateFormat();
  const { language, setLanguage } = useEditLanguage();
  const queryClient = useQueryClient();
  const openOnWebsite = useOpenOnWebsite();
  const wide = useWide();
  const tab = wide ? "text" : wantedTab;
  const name = localized(MODULES[key].label);

  const [draft, setDraft] = useState<LegalContent>(page.draft);
  // Replacing the draft (discard, restore) mounts the field anew, so its undo begins there.
  const [resets, setResets] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [incomplete, setIncomplete] = useState<MissingLegalText[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [explaining, setExplaining] = useState(false);
  // The day "Publish" asks for, the last one it may be, and what the API said about it.
  const [day, setDay] = useState("");
  const [today, setToday] = useState("");
  const [dayError, setDayError] = useState<string | null>(null);
  const { focusField } = useFieldFocus(tab);

  const answered = (next: LegalPage) => {
    queryClient.setQueryData<GetLegalPageResponse>(getLegalPageQueryKey({ path: { key } }), {
      ok: true,
      message: "",
      data: next,
    });
    void queryClient.invalidateQueries({ queryKey: listLegalPagesQueryKey() });
  };
  const { mutateAsync: sendDraft } = useMutation(saveLegalPageDraftMutation());
  const { autosave, status, dirty, saved } = useDraftAutosave<LegalContent, LegalPage>(
    page,
    draft,
    {
      check: draftProblems,
      send: async (content, revision) => {
        const { data } = await sendDraft({
          path: { key },
          body: { revision, content },
          signal: AbortSignal.timeout(SAVE_TIMEOUT),
        });
        return data;
      },
      load: async () => {
        const { data } = await getLegalPage({
          path: { key },
          signal: AbortSignal.timeout(SAVE_TIMEOUT),
          throwOnError: true,
        });
        return data.data;
      },
      // The API keeps the text as it is.
      holds: (now, content) => sameContent(now.draft, content),
      onSaved: (next) => {
        setErrors({});
        setExplaining(false);
        answered(next);
      },
      onInvalid: (problems) =>
        setErrors(Object.fromEntries(problems.map(({ path, code }) => [path, issueText(code)]))),
    },
  );
  const conflict = status.kind === "conflict";
  const { asking, held, ask, asked } = useHeldQuestion<"publish" | "discard" | "restore">(autosave);
  const { offer, ...backup } = useDraftBackup({
    page: { id: `legal-${key}`, revision: page.revision, draft: page.draft },
    draft,
    dirty,
    revision: saved.revision,
    asStored: (content) => content,
  });

  const deferred = useDeferredValue(draft);
  const missing = useMemo(() => missingLegalTexts(deferred), [deferred]);
  // The field itself says which language is empty; an image shows at once.
  const warnings = Object.fromEntries(
    missing
      .filter(({ reason }) => reason === "image")
      .map((each) => [each.language, t("legalPages.noImages")]),
  );
  const shownState = dirty && saved.published ? "changed" : saved.state;
  const last = saved.published;

  const publish = useMutation(publishLegalPageMutation());
  const discard = useMutation({
    mutationFn: () =>
      autosave.perform(async (revision) => {
        const { data } = await discardLegalPageDraft({
          path: { key },
          body: { revision },
          throwOnError: true,
        });
        return data.data;
      }, last?.content),
  });
  const restoreVersion = useMutation({
    mutationFn: ({ id: versionId, content }: LegalVersion) =>
      autosave.perform(async (revision) => {
        const { data } = await restoreLegalPageVersion({
          path: { key, versionId },
          body: { revision },
          throwOnError: true,
        });
        return data.data;
      }, content),
  });
  const busy = publishing || discard.isPending || restoreVersion.isPending;

  const versionId = versions?.id ?? null;
  const version = useLegalVersion(key, versionId);
  const list = useLegalVersions(key, versions !== null);
  const focus = useVersionsFocus(versions, wide);
  const { blocker } = useLeaveSaved(autosave);
  useSaveShortcut(() => void autosave.flush());

  const goTo = (each: MissingLegalText["language"]) => {
    setIncomplete([]);
    setLanguage(each);
    onTab("text");
    focusField(FIELD);
  };

  const replaceDraft = (content: LegalContent) => {
    setDraft(content);
    setErrors({});
    setResets((count) => count + 1);
  };

  /** A conflict has stopped the editor and shows, the rest is told. */
  const failed = (error: unknown) => {
    if (!isConflict(errorCode(error))) toast.error(translateError(errorCode(error)));
  };

  /** Saves, and asks for the day if the text is complete. */
  async function askToPublish() {
    setChecked(true);
    setPublishing(true);
    const current = await autosave.flush();
    setPublishing(false);
    if (!current) return setExplaining(true);
    if (current.missing.length > 0) return setIncomplete(current.missing);
    const now = dayOf(new Date());
    setToday(now);
    setDay(now);
    setDayError(null);
    ask("publish");
  }

  async function publishText() {
    setPublishing(true);
    setDayError(null);
    try {
      const data = await autosave.perform(async (revision) => {
        const answer = await publish.mutateAsync({
          path: { key },
          body: { revision, effectiveDate: day },
        });
        return answer.data;
      });
      autosave.rebase(data);
      asked();
      answered(data);
      void queryClient.invalidateQueries({
        queryKey: listLegalPageVersionsQueryKey({ path: { key } }),
      });
      toast.success(t("pages.editor.publishedToast"), {
        description: t("pages.editor.publishedText", { title: name }),
      });
    } catch (error) {
      // The day can be put right where it is asked for.
      if (errorCode(error) === "effective_date_invalid") {
        setDayError(translateError("effective_date_invalid"));
      } else {
        asked();
        failed(error);
      }
    } finally {
      setPublishing(false);
    }
  }

  const replaced = (data: LegalPage) => {
    autosave.rebase(data, data.draft);
    asked();
    answered(data);
    replaceDraft(data.draft);
    backup.settle();
  };

  /** Loads the text anew; what is not saved here is offered again after that. */
  const reload = () => {
    backup.flush();
    onReload();
  };

  /** "As of 01.11.2026, applied until 20.12.2026": until the next one's day. */
  function versionLabel(): string | null {
    if (!version.data) return null;
    const date = formatDay(version.data.effectiveDate);
    const at = list.data?.findIndex(({ id }) => id === versionId) ?? -1;
    if (at < 0) return t("legalPages.asOf", { date });
    const next = list.data?.[at - 1];
    return next
      ? t("legalPages.appliedUntil", { date, until: formatDay(next.effectiveDate) })
      : t("legalPages.applies", { date });
  }

  const chooseVersion = (id: string | null) => {
    // Narrow, the draft is the editor itself; a version is a screen after the list.
    if (wide) onVersions({ id });
    else onVersions(id === null ? null : { id }, true);
  };
  const preview = (
    <PreviewCode>
      {({ LegalPreview }) =>
        versionId === null ? (
          <LegalPreview
            page={key}
            content={deferred}
            // A draft gets its day when it is published.
            effectiveDate={shownState === "published" ? (last?.effectiveDate ?? null) : null}
            marked={missing
              .filter(({ reason }) => reason !== "required" || checked)
              .map((each) => each.language)}
            // The website shows the last version, not the draft.
            onView={
              last ? () => void openOnWebsite(modulePath(key, language), { live: true }) : undefined
            }
          />
        ) : (
          <LegalPreview
            page={key}
            content={version.data?.content ?? null}
            effectiveDate={version.data?.effectiveDate ?? null}
            marked={[]}
            strip={
              <VersionStrip
                version={version}
                label={versionLabel()}
                busy={busy || conflict}
                onRestore={() => {
                  restoreVersion.reset();
                  ask("restore");
                }}
                onBack={() => onVersions(null)}
              />
            }
          />
        )
      }
    </PreviewCode>
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(next) => onTab(next as LegalTab)}
      className="flex h-full min-h-0 flex-col gap-0"
    >
      <EditorBar
        title={name}
        back={
          <Link
            to="/legal-pages"
            aria-label={t("legalPages.back")}
            className={cn(
              "inline-flex shrink-0 items-center justify-center hover:bg-muted",
              BAR_ICON,
            )}
          >
            <ArrowLeft aria-hidden className="size-4" />
          </Link>
        }
        badge={<PageStateBadge state={shownState} />}
      >
        <div className="mr-auto min-w-0 sm:mr-0">
          <SaveStatus
            status={status}
            describe={({ path, code }) =>
              `${t("legalPages.text")} (${path.toUpperCase()}): ${issueText(code)}`
            }
            explaining={explaining}
            onExplaining={setExplaining}
            onRetry={() => void autosave.flush()}
            onGo={({ path }) => goTo(path === "en" ? "en" : "de")}
            onReload={reload}
          />
        </div>
        <Button
          ref={focus.button}
          variant="ghost"
          size="sm"
          className={cn("hidden md:inline-flex", versions && "bg-muted")}
          aria-pressed={versions !== null}
          onClick={() => (versions ? onVersions(null) : onVersions({ id: null }, true))}
        >
          <History aria-hidden />
          {t("pages.versions.title")}
        </Button>
        {/* Nothing in it otherwise: from md on, versions have their button. */}
        {(!wide || last) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={focus.menu}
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
              {last && (
                <DropdownMenuItem
                  disabled={busy || conflict || shownState === "published"}
                  onClick={() => ask("discard")}
                >
                  <Undo2 aria-hidden />
                  {t("legalPages.discard")}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button
          size="sm"
          className={BAR_BUTTON}
          // It would publish the draft, not the version one is looking at.
          disabled={busy || conflict || versionId !== null || shownState === "published"}
          onClick={() => void askToPublish()}
        >
          {t("pages.editor.publish")}
        </Button>
      </EditorBar>

      <div className={EDITOR_GRID}>
        {versions && (
          <VersionsHeader
            ref={focus.title}
            // Narrow, a version is a screen after the list.
            toList={versionId !== null && !wide}
            onVersions={onVersions}
          />
        )}
        {versions && (wide || versionId === null) && (
          <div className="relative col-start-1 row-start-2 min-h-0 overflow-y-auto md:border-r">
            <div className="mx-auto flex w-full max-w-[80ch] flex-col gap-4 p-4">
              <LegalVersionList
                versions={list}
                page={saved}
                state={shownState}
                chosen={versionId}
                onChoose={chooseVersion}
              />
            </div>
          </div>
        )}
        {!wide && !versions && (
          <div className="border-b px-4 pt-2">
            <TabsList variant="line" className="justify-start">
              {TABS.map((each) => (
                <TabsTrigger key={each} value={each} className="flex-none px-3">
                  {t(each === "text" ? "legalPages.text" : "pages.editor.tabs.preview")}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        )}
        {/* Only hidden while something else shows: the field keeps its cursor and its undo. */}
        <div
          className={cn(
            "relative min-h-0 overflow-y-auto md:row-span-2 md:row-start-1 md:border-r",
            (versions || tab === "preview") && "hidden",
          )}
        >
          <TabsContent
            value="text"
            keepMounted
            // From md on there are no tabs to belong to.
            {...(wide && { role: "region", "aria-label": name, "aria-labelledby": undefined })}
            className="@container mx-auto flex min-h-full w-full max-w-[80ch] flex-col gap-4 p-4"
          >
            {conflict && <ConflictAlert onReload={reload} />}
            {offer && (
              <BackupAlert
                offer={offer}
                outdated={backup.outdated}
                onRestore={() => {
                  replaceDraft(offer.content);
                  backup.settle();
                }}
                onDrop={backup.settle}
              />
            )}
            <MarkdownField
              key={resets}
              id={fieldId(FIELD)}
              label={t("legalPages.text")}
              description={t("legalPages.textHint")}
              value={draft}
              onChange={(update) => {
                setDraft(update);
                setErrors({});
              }}
              errors={errors}
              warnings={warnings}
              required
              checked={checked}
              images={false}
              fill
            />
          </TabsContent>
        </div>
        {wide || versionId !== null ? (
          <section aria-label={t("pages.preview.title")} className={PREVIEW_PANE}>
            {preview}
          </section>
        ) : (
          !versions && (
            <TabsContent value="preview" className="min-h-0 min-w-0">
              {preview}
            </TabsContent>
          )
        )}
      </div>

      <IncompleteDialog
        text={t("legalPages.incompleteText")}
        missing={incomplete.map((each) => ({ ...each, path: FIELD }))}
        placeOf={(each) =>
          t(each.reason === "image" ? "legalPages.imagePlace" : "legalPages.place", {
            language: each.language.toUpperCase(),
          })
        }
        onClose={() => setIncomplete([])}
        onGo={(each) => goTo(each.language)}
      />
      <LegalPublishDialog
        open={asking === "publish"}
        name={name}
        day={day}
        onDay={(next) => {
          setDay(next);
          setDayError(null);
        }}
        today={today}
        last={last?.effectiveDate ?? null}
        error={dayError}
        busy={!held || publishing}
        onClose={asked}
        onPublish={() => void publishText()}
      />
      <ActionDialog
        open={asking === "discard"}
        onOpenChange={(open) => !open && asked()}
        title={t("pages.editor.discardQuestion")}
        description={t("legalPages.discardText", {
          date: last ? formatDay(last.effectiveDate) : "",
        })}
        action={t("pages.editor.discard")}
        destructive
        busy={!held || discard.isPending}
        onAction={() =>
          discard.mutate(undefined, {
            onSuccess: (data) => {
              replaced(data);
              toast.success(t("pages.editor.discarded"));
            },
            onError: (failure) => {
              asked();
              failed(failure);
            },
          })
        }
      />
      <ActionDialog
        open={asking === "restore"}
        onOpenChange={(open) => !open && asked()}
        title={t("pages.versions.restoreQuestion")}
        description={[
          t("legalPages.restoreReplaces", {
            date: version.data ? formatDay(version.data.effectiveDate) : "",
          }),
          shownState !== "published" && t("pages.versions.restoreLoses"),
          t("pages.versions.restoreLater"),
        ]
          .filter(Boolean)
          .join(" ")}
        action={t("pages.versions.restore")}
        // Once restored, the button that asked is gone with the versions.
        finalFocus={() => !restoreVersion.isSuccess || (wide ? focus.button : focus.menu).current}
        busy={!held || restoreVersion.isPending || !version.data}
        onAction={() => {
          const { data: chosen } = version;
          if (!chosen) return;
          restoreVersion.mutate(chosen, {
            onSuccess: (data) => {
              replaced(data);
              onVersions(null);
              toast.success(t("legalPages.restored", { date: formatDay(chosen.effectiveDate) }));
            },
            onError: (failure) => {
              asked();
              failed(failure);
            },
          });
        }}
      />
      <LeaveDialog
        open={blocker.status === "blocked"}
        title={t("pages.editor.leaveQuestion")}
        text={t("pages.editor.leaveText", { title: name })}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </Tabs>
  );
}
