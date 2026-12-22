import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Field, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { SelectField } from "@/components/form/select-field.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { getMeQueryKey, updateMeMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Me } from "@/lib/api/internal/types.gen.ts";
import { applyIssues, useIssueText } from "@/lib/form/server-errors.ts";
import { setLanguage } from "@/lib/i18n/i18n.ts";
import { LANGUAGES, type Language } from "@/lib/i18n/languages.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** Name and language; username and address cannot change in phase 1. */
export function ProfileCard({ me }: { me: Me }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const update = useMutation(updateMeMutation());

  const form = useForm({
    defaultValues: { name: me.name, language: me.language as Language },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        const result = await update.mutateAsync({ body: value });
        queryClient.setQueryData(getMeQueryKey(), result);
        setLanguage(result.data.language);
        formApi.reset(value);
        toast.success(t("account.profile.saved"));
      } catch (error) {
        if (!applyIssues(formApi, error, issueText)) setFormError(translateError(errorCode(error)));
      }
    },
  });

  return (
    <Card>
      <form
        noValidate
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <CardHeader>
          <CardTitle>{t("account.profile.title")}</CardTitle>
          <CardDescription>{t("account.profile.description")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <form.Field
            name="name"
            validators={{
              onSubmit: ({ value }) => (value.trim() ? undefined : t("form.required")),
            }}
          >
            {(field) => (
              <TextField field={field} label={t("account.profile.name")} autoComplete="name" />
            )}
          </form.Field>
          <form.Field name="language">
            {(field) => (
              <SelectField
                field={field}
                label={t("account.profile.language")}
                options={LANGUAGES.map((language) => ({
                  value: language,
                  label: t(`language.${language}`),
                }))}
              />
            )}
          </form.Field>
          <Field>
            <FieldLabel htmlFor="username" className="font-medium">
              {t("account.profile.username")}
            </FieldLabel>
            <Input id="username" value={me.username} disabled className={CONTROL} />
          </Field>
          <Field>
            <FieldLabel htmlFor="email" className="font-medium">
              {t("account.profile.email")}
            </FieldLabel>
            <Input id="email" type="email" value={me.email} disabled className={CONTROL} />
          </Field>
          {formError && (
            <div className="md:col-span-2">
              <FormError message={formError} />
            </div>
          )}
        </CardContent>
        <CardFooter>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" className="h-control-touch md:h-control" disabled={submitting}>
                {t("account.profile.save")}
              </Button>
            )}
          </form.Subscribe>
        </CardFooter>
      </form>
    </Card>
  );
}
