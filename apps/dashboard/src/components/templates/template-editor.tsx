import type { Block } from "@jg/blocks/schema";
import { useMutation } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { Check, ChevronLeft, LayoutTemplate, LoaderCircle } from "lucide-react";
import { lazy, Suspense, useDeferredValue, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { BlockContext, type BlockFormContext } from "@/components/blocks/block-context.ts";
import { BlockList } from "@/components/blocks/block-list.tsx";
import { pathOf, placeOf } from "@/components/blocks/block-tree.ts";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { blockProblems } from "@/components/pages/editor/draft-check.ts";
import { type FieldErrors, fieldOf, withoutErrors } from "@/components/pages/editor/fields.ts";
import {
  BAR_BUTTON,
  BAR_ICON,
  EDITOR_GRID,
  PREVIEW_PANE,
} from "@/components/pages/editor/layout.ts";
import { useFieldFocus } from "@/components/pages/editor/use-field-focus.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { updateTemplateMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection, Template } from "@/lib/api/internal/types.gen.ts";
import type { SaveProblem } from "@/lib/content/autosave.ts";
import { issuesOf } from "@/lib/content/collection-cache.ts";
import { sameContent } from "@/lib/content/page-draft.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { useWide } from "@/lib/use-wide.ts";
import { DeleteTemplateDialog, RenameTemplateDialog } from "./template-dialogs.tsx";
import { TemplateMenu } from "./template-menu.tsx";
import { useDuplicateTemplate, useTemplates } from "./use-templates.ts";

/** Brings the website's renderers with it, as in the page editor. */
const TemplatePreview = lazy(() =>
  import("@/components/preview/page-preview.tsx").then((module) => ({
    default: module.TemplatePreview,
  })),
);

/** Below md the preview is a tab; from there on it stands beside the blocks. */
export type TemplateTab = "content" | "preview";

/**
 * A template (design system: PageTemplateEditor): the blocks and the preview of the page editor,
 * without a draft. What is saved counts for the next subpage at once, so it saves only when asked
 * to, and leaving without that asks. Empty fields are fine; the subpage checks them.
 */
export function TemplateEditor({
  collection,
  template,
  tab: wantedTab,
  onTab,
}: {
  collection: Collection;
  template: Template;
  tab: TemplateTab;
  onTab: (tab: TemplateTab) => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const { setLanguage } = useEditLanguage();
  const navigate = useNavigate();
  const wide = useWide();
  const tab = wide ? "content" : wantedTab;
  const { refresh } = useTemplates(collection.id);
  const duplicate = useDuplicateTemplate(collection.id);
  const update = useMutation(updateTemplateMutation());

  const [name, setName] = useState(template.name);
  const [blocks, setBlocks] = useState(template.blocks as Block[]);
  // As they were sent, not as they came back: the API trims, the fields keep what was typed.
  const [stored, setStored] = useState(blocks);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [openBlock, setOpenBlock] = useState<string | null>(null);
  const [asking, setAsking] = useState<"rename" | "delete" | null>(null);
  const { reveal, focusField } = useFieldFocus(tab);
  const deferred = useDeferredValue(blocks);
  const dirty = !sameContent(blocks, stored);

  // What leaving looks at, also when it had to wait for a save that was on its way.
  const latest = useRef({ blocks, stored });
  useEffect(() => {
    latest.current.blocks = blocks;
  }, [blocks]);
  const saving = useRef<Promise<void> | null>(null);
  const gone = useRef(false);
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (gone.current || current.pathname === next.pathname) return false;
      await saving.current;
      return !sameContent(latest.current.blocks, latest.current.stored);
    },
    enableBeforeUnload: () => dirty && !gone.current,
    withResolver: true,
  });

  /** Shows what the API would refuse, or did, at its field. */
  const point = (problems: SaveProblem[]) => {
    setErrors(Object.fromEntries(problems.map(({ path, code }) => [path, issueText(code)])));
    const { path, language } = fieldOf(problems[0]!.path);
    if (language) setLanguage(language);
    onTab("content");
    focusField(path);
  };

  async function send(sent: Block[]) {
    try {
      await update.mutateAsync({ path: { id: template.id }, body: { name, blocks: sent } });
      latest.current.stored = sent;
      setStored(sent);
      setErrors({});
      void refresh();
    } catch (error) {
      const problems = [...issuesOf(error)].map(([path, code]) => ({ path, code }));
      if (problems.length > 0) point(problems);
      else toast.error(translateError(errorCode(error)));
    }
  }

  function save() {
    if (!dirty || saving.current) return;
    const problems = blockProblems(blocks);
    if (problems.length > 0) return point(problems);
    saving.current = send(blocks).finally(() => {
      saving.current = null;
    });
  }

  // Ctrl/Cmd + S saves, as in every editor.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const blockContext: BlockFormContext = {
    errors,
    shown: [],
    checked: false,
    definitions: collection.properties,
    multiton: true,
    reveal,
    focus: focusField,
  };

  const preview = (
    <Suspense fallback={<div className="h-full bg-muted" />}>
      <TemplatePreview
        collection={collection}
        blocks={deferred}
        selected={openBlock}
        onSelect={(id) => {
          const place = placeOf(blocks, id);
          if (!place) return;
          onTab("content");
          focusField(pathOf(blocks, place));
        }}
      />
    </Suspense>
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(next) => onTab(next as TemplateTab)}
      className="flex h-full min-h-0 flex-col gap-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to="/collections/$id/settings"
            params={{ id: collection.id }}
            search={{ tab: "templates" }}
            aria-label={t("templates.back")}
            className={cn(
              "inline-flex shrink-0 items-center justify-center hover:bg-muted",
              BAR_ICON,
            )}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </Link>
          <h1 className="min-w-0 truncate type-card-title">{name}</h1>
          <Badge variant="draft">
            <LayoutTemplate aria-hidden />
            {t("pages.template")}
          </Badge>
        </div>
        {/* A row of its own on the phone, so nothing moves when the first change shows there. */}
        <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
          <SaveState saving={update.isPending} dirty={dirty} saved={update.isSuccess} />
          <TemplateMenu
            label={t("pages.editor.more")}
            variant="outline"
            onRename={() => setAsking("rename")}
            onDuplicate={() => {
              // A copy of what is on the screen, saved or not.
              const problems = blockProblems(blocks);
              if (problems.length > 0) point(problems);
              else void duplicate(() => Promise.resolve({ name, blocks }));
            }}
            onDelete={() => setAsking("delete")}
          />
          <Button
            size="sm"
            className={BAR_BUTTON}
            disabled={!dirty || update.isPending}
            onClick={save}
          >
            {t("templates.save")}
          </Button>
        </div>
      </div>
      <div className={EDITOR_GRID}>
        <div className="border-b px-4 pt-2 md:border-r">
          <TabsList variant="line" className="justify-start">
            {(wide ? (["content"] as const) : (["content", "preview"] as const)).map((each) => (
              <TabsTrigger key={each} value={each} className="flex-none px-3">
                {t(`pages.editor.tabs.${each}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {/* `relative` keeps hidden inputs inside, as in the shell. */}
        <div
          className={cn(
            "relative min-h-0 overflow-y-auto md:border-r",
            tab === "preview" && "hidden",
          )}
        >
          <div className="@container mx-auto flex w-full max-w-[80ch] flex-col gap-4 p-4">
            <TabsContent value="content" keepMounted className="flex flex-col gap-4">
              <BlockContext value={blockContext}>
                <BlockList
                  blocks={blocks}
                  onBlocks={(change, touched) => {
                    setBlocks(change);
                    setErrors((current) => withoutErrors(current, touched));
                  }}
                  open={openBlock}
                  onOpen={setOpenBlock}
                />
              </BlockContext>
            </TabsContent>
          </div>
        </div>
        {wide ? (
          <section aria-label={t("pages.preview.title")} className={PREVIEW_PANE}>
            {preview}
          </section>
        ) : (
          <TabsContent value="preview" className="min-h-0 min-w-0">
            {preview}
          </TabsContent>
        )}
      </div>

      <RenameTemplateDialog
        collectionId={collection.id}
        template={asking === "rename" ? { id: template.id, name } : null}
        onClose={() => setAsking(null)}
        onDone={(renamed) => setName(renamed.name)}
      />
      <DeleteTemplateDialog
        template={asking === "delete" ? { id: template.id, name } : null}
        onClose={() => setAsking(null)}
        onDone={() => {
          gone.current = true;
          void navigate({
            to: "/collections/$id/settings",
            params: { id: collection.id },
            search: { tab: "templates" },
          }).then(refresh);
        }}
      />
      <ActionDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => !open && blocker.reset?.()}
        title={t("templates.leaveQuestion")}
        description={t("templates.leaveText", { name })}
        action={t("pages.editor.leave")}
        destructive
        onAction={() => blocker.proceed?.()}
      />
    </Tabs>
  );
}

/** "Not saved" with a dot, "Saving", and "Saved" once it was. */
function SaveState({ saving, dirty, saved }: { saving: boolean; dirty: boolean; saved: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      role="status"
      data-slot="save-status"
      className="mr-auto flex items-center gap-1.5 px-2 text-muted-foreground"
    >
      {saving ? (
        <>
          <LoaderCircle aria-hidden className="size-3.5 animate-spin motion-reduce:animate-none" />
          {t("pages.editor.saving")}
        </>
      ) : dirty ? (
        <span className="flex items-center gap-1.5 text-warning">
          <span aria-hidden className="size-1.5 rounded-full bg-warning" />
          {t("pages.editor.unsaved")}
        </span>
      ) : (
        saved && (
          <>
            <Check aria-hidden className="size-3.5 text-success" />
            {t("pages.editor.saved")}
          </>
        )
      )}
    </span>
  );
}
