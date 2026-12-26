import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, Trash2, User } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { ContactMethodForm } from "@/components/contact/contact-method-form.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { LoadError, SkeletonRows } from "@/components/content/list-states.tsx";
import { SortableList } from "@/components/content/sortable-list.tsx";
import { DeleteDialog } from "@/components/form/delete-dialog.tsx";
import { LeaveDialog } from "@/components/form/leave-dialog.tsx";
import { IconGraphic } from "@/components/icons/icon-graphic.tsx";
import { Page } from "@/components/page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { selectData } from "@/lib/api/client.ts";
import {
  deleteContactMethodMutation,
  listContactMethodsOptions,
  listContactMethodsQueryKey,
  setContactMethodOrderMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ContactMethod, ListContactMethodsResponse } from "@/lib/api/internal/types.gen.ts";
import { moved } from "@/lib/content/moved.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { addressOf } from "@/lib/modules/contact-method.ts";

export const Route = createFileRoute("/_app/contact")({ component: ContactPage });

/** The form of a method that does not exist yet. */
const NEW = "new";
const toggleId = (id: string) => `contact-method-${id}`;

/**
 * The icons of the contact page in their order (design system: PageContactMethods). A row opens
 * its form below it, one at a time; a move is saved when it is dropped.
 */
function ContactPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const queryClient = useQueryClient();
  const query = useQuery({ ...listContactMethodsOptions(), select: selectData });
  const [methods, setMethods] = useState<ContactMethod[] | null>(null);
  useEffect(() => {
    if (query.data) setMethods(query.data);
  }, [query.data]);
  /** Loads the list again and shows it at once, together with what follows, e.g. a closed form. */
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: listContactMethodsQueryKey() });
    const stored = queryClient.getQueryData<ListContactMethodsResponse>(
      listContactMethodsQueryKey(),
    );
    if (stored) setMethods(stored.data);
  };

  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  /** What was to be opened, or closed, while another form had changes. */
  const [wanted, setWanted] = useState<{ open: string | null } | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Kept while its dialog closes.
  const [marked, setMarked] = useState<ContactMethod | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const remove = useMutation(deleteContactMethodMutation());
  const order = useMutation({
    ...setContactMethodOrderMutation(),
    onSuccess: ({ data }) =>
      queryClient.setQueryData(listContactMethodsQueryKey(), (old) => old && { ...old, data }),
    onError: (failure) => {
      toast.error(translateError(errorCode(failure)));
      // Back to what is stored, e.g. after one was made in another tab.
      setMethods(query.data ?? null);
      void refresh();
    },
  });

  const move = (list: ContactMethod[]) => {
    setMethods(list);
    order.mutate({ body: { contactMethods: list.map(({ id }) => id) } });
  };
  const request = (next: string | null) => {
    if (dirty) setWanted({ open: next });
    else setOpen(next);
  };
  const close = () => {
    // The form goes, and what had the focus with it.
    const opener = open && open !== NEW ? document.getElementById(toggleId(open)) : null;
    (opener ?? createButton.current)?.focus();
    setOpen(null);
  };
  const nameOf = (id: string | null) => {
    const method = methods?.find((each) => each.id === id);
    return method ? localized(method.label) : t("contact.new");
  };

  const form = (method: ContactMethod | null) => (
    <EditLanguageProvider>
      <ContactMethodForm method={method} onDirty={setDirty} onSaved={refresh} onClose={close} />
    </EditLanguageProvider>
  );
  const button = (
    <Button
      ref={createButton}
      variant={open === null ? "default" : "outline"}
      className="h-control-touch md:h-control"
      onClick={() => open !== NEW && request(NEW)}
    >
      <Plus aria-hidden />
      {t("contact.create")}
    </Button>
  );
  const empty = methods?.length === 0 && open !== NEW;

  return (
    <Page title={t("nav.contact")} actions={methods && !empty ? button : undefined}>
      <p className="text-muted-foreground">
        <Trans
          i18nKey="contact.text"
          components={{
            images: (
              <Link
                to="/profile-images"
                className="text-primary-ink underline underline-offset-4"
              />
            ),
          }}
        />
      </p>
      {methods === null ? (
        query.isError ? (
          <LoadError
            title={t("contact.loadError")}
            text={t("modules.nothingLost")}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <SkeletonRows />
        )
      ) : empty ? (
        <EmptyState
          icon={<User />}
          title={t("contact.emptyTitle")}
          text={t("contact.emptyText")}
          action={button}
        />
      ) : (
        <div role="group" aria-label={t("contact.list")} className="flex flex-col gap-2">
          <SortableList
            className="flex flex-col gap-2 empty:hidden"
            items={methods.map((method) => ({
              id: method.id,
              name: localized(method.label),
              method,
            }))}
            onMove={(from, to) => move(moved(methods, from, to))}
            disabled={order.isPending}
          >
            {({ id, name, method }, grip) => (
              <Row
                open={open === id}
                head={
                  <>
                    {grip}
                    <button
                      type="button"
                      id={toggleId(id)}
                      aria-expanded={open === id}
                      onClick={() => request(open === id ? null : id)}
                      className="flex min-h-control-touch min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring/50"
                    >
                      <span className="grid size-8 shrink-0 place-items-center bg-muted">
                        <IconGraphic icon={method.icon} />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{name}</span>
                        <span className="truncate text-muted-foreground">{addressOf(method)}</span>
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-control-touch md:size-control"
                      aria-label={t("contact.deleteOf", { name })}
                      onClick={() => {
                        remove.reset();
                        setMarked(method);
                        setDeleting(true);
                      }}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </>
                }
              >
                {open === id && form(method)}
              </Row>
            )}
          </SortableList>
          {open === NEW && (
            <Row
              open
              head={
                <h2 className="flex min-h-control-touch items-center px-2 font-medium">
                  {t("contact.new")}
                </h2>
              }
            >
              {form(null)}
            </Row>
          )}
        </div>
      )}

      <LeaveDialog
        open={wanted !== null}
        title={t("contact.leaveQuestion")}
        text={t("contact.leaveText", { name: nameOf(open) })}
        onStay={() => setWanted(null)}
        onLeave={() => {
          setOpen(wanted?.open ?? null);
          setWanted(null);
        }}
      />
      <DeleteDialog
        open={deleting}
        title={t("contact.deleteQuestion", { name: marked && localized(marked.label) })}
        text={t("contact.deleteText")}
        onClose={() => setDeleting(false)}
        // The button that opened it is gone with the row.
        finalFocus={() => (remove.isSuccess ? createButton.current : true)}
        onDelete={async () => {
          if (!marked) return;
          await remove.mutateAsync({ path: { id: marked.id } });
          toast.success(t("contact.deleted", { name: localized(marked.label) }));
          if (open === marked.id) setOpen(null);
          await refresh();
        }}
      />
    </Page>
  );
}

/** A contact method, or a new one: its row, and its form below while that is open. */
function Row({ open, head, children }: { open: boolean; head: ReactNode; children: ReactNode }) {
  return (
    <div className={cn("border bg-background", open && "border-primary ring-1 ring-primary")}>
      <div className="flex items-center gap-1 p-1">{head}</div>
      {children}
    </div>
  );
}
