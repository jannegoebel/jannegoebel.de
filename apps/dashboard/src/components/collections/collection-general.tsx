import { LANGUAGES, type Language, type Localized, pathOf } from "@jg/content/plain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Field, FieldDescription, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { Switch } from "@/components/_shadcn/ui/switch.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { CONTROL, FIELD_HEAD } from "@/components/auth/auth-page.tsx";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { MarkdownField } from "@/components/form/markdown-field.tsx";
import { missingLanguages } from "@/lib/content/localized.ts";
import { FormError } from "@/components/form/form-error.tsx";
import { config } from "@/config.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  deleteCollectionMutation,
  getNavigationQueryKey,
  listCollectionsQueryKey,
  removeCollectionPreviousSlugMutation,
  updateCollectionMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection } from "@/lib/api/internal/types.gen.ts";
import { issuesOf, useCollectionSaved } from "@/lib/content/collection-cache.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { PreviousSlugs } from "./previous-slugs.tsx";

type Errors = Partial<Record<"label" | "slug" | "description", Partial<Record<Language, string>>>>;

const trimmed = (value: Localized<string>) => ({ de: value.de.trim(), en: value.en.trim() });

/** Label, slug, description, key, type, old addresses and visibility; below, deleting. */
export function CollectionGeneral({ collection }: { collection: Collection }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const saved = useCollectionSaved();
  const multiton = collection.type === "multiton";
  const [label, setLabel] = useState(collection.label);
  const [slug, setSlug] = useState(collection.slug);
  const [description, setDescription] = useState(collection.description ?? { de: "", en: "" });
  const [visible, setVisible] = useState(collection.visible);
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const update = useMutation(updateCollectionMutation());
  const removePreviousSlug = useMutation(removeCollectionPreviousSlugMutation());
  const host = new URL(config.websiteUrl).host;

  const submit = async () => {
    setChecked(true);
    setFormError(null);
    const incomplete =
      missingLanguages(label, true).length +
      missingLanguages(slug, true).length +
      (multiton ? missingLanguages(description, false).length : 0);
    if (incomplete > 0) return;
    try {
      const { data } = await update.mutateAsync({
        path: { id: collection.id },
        body: {
          label: trimmed(label),
          slug: trimmed(slug),
          visible,
          ...(multiton && { description }),
        },
      });
      saved(data);
      setErrors({});
      toast.success(t("collections.saved"));
    } catch (error) {
      const next: Errors = {};
      for (const [path, code] of issuesOf(error)) {
        const [field, language] = path.split(".") as [keyof Errors, Language];
        if (["label", "slug", "description"].includes(field) && LANGUAGES.includes(language)) {
          next[field] = { ...next[field], [language]: issueText(code) };
        }
      }
      setErrors(next);
      if (Object.keys(next).length === 0) setFormError(translateError(errorCode(error)));
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("collections.tabs.general")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            id="collection-general"
            noValidate
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <LocalizedField
              id="general-label"
              label={t("collections.label")}
              value={label}
              onChange={(next) => {
                setLabel(next);
                setErrors(({ label: _, ...rest }) => rest);
              }}
              required
              checked={checked}
              maxLength={60}
              errors={errors.label}
              description={t("collections.labelText")}
            />
            <LocalizedField
              id="general-slug"
              label={t("collections.slug")}
              value={slug}
              onChange={(next) => {
                setSlug(next);
                setErrors(({ slug: _, ...rest }) => rest);
              }}
              required
              checked={checked}
              maxLength={80}
              errors={errors.slug}
              description={`${host}${pathOf("de", slug.de)} · ${pathOf("en", slug.en)}`}
            />
            {multiton && (
              <div className="md:col-span-2">
                <MarkdownField
                  id="general-description"
                  label={t("collections.description")}
                  value={description}
                  onChange={(update) => {
                    setDescription(update);
                    setErrors(({ description: _, ...rest }) => rest);
                  }}
                  checked={checked}
                  rows={6}
                  errors={errors.description}
                  description={t("collections.descriptionText")}
                />
              </div>
            )}
            <FixedField id="general-key" label={t("collections.key")} value={collection.key} />
            <FixedField
              id="general-type"
              label={t("collections.type")}
              value={t(`collections.types.${collection.type}`)}
            />
            {collection.previousSlugs.length > 0 && (
              <div className="md:col-span-2">
                <PreviousSlugs
                  previousSlugs={collection.previousSlugs}
                  onRemove={async (entryId) => {
                    const { data } = await removePreviousSlug.mutateAsync({
                      path: { id: collection.id, entryId },
                    });
                    saved(data);
                  }}
                />
              </div>
            )}
            <label className="flex items-center gap-2 md:col-span-2">
              <Switch checked={visible} onCheckedChange={setVisible} />
              <span className="type-ui">{t("collections.visible")}</span>
            </label>
            <div className="md:col-span-2">
              <FormError message={formError} />
            </div>
          </form>
        </CardContent>
        <CardFooter className="justify-end">
          <Button
            type="submit"
            form="collection-general"
            className="h-control-touch md:h-control"
            disabled={update.isPending}
          >
            {t("collections.save")}
          </Button>
        </CardFooter>
      </Card>
      <DeleteCollection collection={collection} />
    </>
  );
}

/** Key and type: set when the collection was made, shown but never changed. */
function FixedField({ id, label, value }: { id: string; label: string; value: string }) {
  const { t } = useTranslation();
  return (
    <Field>
      <div className={FIELD_HEAD}>
        <FieldLabel htmlFor={id} className="font-medium">
          {label}
        </FieldLabel>
      </div>
      <Input id={id} value={value} disabled readOnly className={CONTROL} />
      <FieldDescription>{t("collections.fixed")}</FieldDescription>
    </Field>
  );
}

/** A multiton only without subpages; a singleton with its page, which the question says. */
function DeleteCollection({ collection }: { collection: Collection }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocked = collection.type === "multiton" && collection.subpageCount > 0;
  const remove = useMutation({
    ...deleteCollectionMutation(),
    onSuccess: async () => {
      setAsking(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: listCollectionsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getNavigationQueryKey() }),
      ]);
      toast.success(t("collections.deleted", { label: localized(collection.label) }));
      void navigate({ to: "/contents" });
    },
    onError: (failure) => {
      setAsking(false);
      setError(translateError(errorCode(failure)));
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("collections.deleteTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {blocked ? (
          <Alert>
            <TriangleAlert aria-hidden />
            <AlertTitle>
              {t("collections.notEmptyTitle", { count: collection.subpageCount })}
            </AlertTitle>
            <AlertDescription>{t("collections.notEmptyText")}</AlertDescription>
          </Alert>
        ) : (
          <p className="text-muted-foreground">{t(`collections.deleteText.${collection.type}`)}</p>
        )}
        <FormError message={error} />
      </CardContent>
      <CardFooter className="justify-end">
        <Button
          variant="destructive"
          className="h-control-touch md:h-control"
          disabled={blocked}
          onClick={() => {
            setError(null);
            setAsking(true);
          }}
        >
          <Trash2 aria-hidden />
          {t("collections.delete")}
        </Button>
      </CardFooter>
      <ActionDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("collections.deleteQuestion", { label: localized(collection.label) })}
        description={t(`collections.deleteText.${collection.type}`)}
        action={t("collections.delete")}
        destructive
        busy={remove.isPending}
        onAction={() => remove.mutate({ path: { id: collection.id } })}
      />
    </Card>
  );
}
