import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { SelectField } from "@/components/form/select-field.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { checkSetupCode, runSetup } from "@/lib/api/internal/sdk.gen.ts";
import { setupIsOpen } from "@/lib/auth/session.ts";
import { applyIssues, useIssueText } from "@/lib/form/server-errors.ts";
import { useCountdown, waitIfLimited } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { FALLBACK_LANGUAGE, LANGUAGES, type Language } from "@/lib/i18n/languages.ts";

/** The first setup of a fresh installation; closed for good once the User exists. */
export const Route = createFileRoute("/setup")({
  beforeLoad: async ({ context }) => {
    if (!(await setupIsOpen(context.queryClient))) throw redirect({ to: "/sign-in" });
  },
  component: SetupPage,
});

function SetupPage() {
  const [code, setCode] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  // A code that stopped working on the way, e.g. after a restart, leads back to the first step.
  const restart = (message: string) => {
    setCode(null);
    setCodeError(message);
  };
  return code === null ? (
    <CodeStep onDone={setCode} initialError={codeError} />
  ) : (
    <AccountStep code={code} onCodeInvalid={restart} />
  );
}

/** Step 1: the code from the API's log, checked on its own. */
function CodeStep({
  onDone,
  initialError,
}: {
  onDone: (code: string) => void;
  initialError: string | null;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const [formError, setFormError] = useState<string | null>(null);
  const wait = useCountdown();

  const form = useForm({
    defaultValues: { code: "" },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        await checkSetupCode({ body: { code: value.code }, throwOnError: true });
        onDone(value.code);
      } catch (error) {
        if (waitIfLimited(error, wait)) return;
        const code = errorCode(error);
        if (code === "setup_code_invalid") {
          formApi.setFieldMeta("code", (meta) => ({
            ...meta,
            errorMap: { ...meta.errorMap, onServer: translateError(code) },
          }));
        } else setFormError(translateError(code));
      }
    },
  });

  // The error of a code that stopped working on the way, until it is typed again.
  useEffect(() => {
    if (!initialError) return;
    form.setFieldMeta("code", (meta) => ({
      ...meta,
      errorMap: { ...meta.errorMap, onServer: initialError },
    }));
  }, [form, initialError]);

  return (
    <AuthPage>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <AuthHead
          step={t("auth.setup.step1")}
          title={t("auth.setup.title")}
          text={t("auth.setup.text")}
        />
        <form.Field
          name="code"
          validators={{ onSubmit: ({ value }) => (value.trim() ? undefined : t("form.required")) }}
        >
          {(field) => (
            <TextField
              field={field}
              label={t("auth.setup.code")}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              autoFocus
            />
          )}
        </form.Field>
        <FormError message={formError} />
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" className={MAIN_ACTION} disabled={submitting || wait.left > 0}>
              {wait.left > 0
                ? t("auth.signIn.submitIn", { seconds: wait.left })
                : t("auth.setup.next")}
            </Button>
          )}
        </form.Subscribe>
      </form>
    </AuthPage>
  );
}

/** Step 2: the one account. Afterwards comes the mail to confirm the address. */
function AccountStep({
  code,
  onCodeInvalid,
}: {
  code: string;
  onCodeInvalid: (message: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const wait = useCountdown();
  const required = ({ value }: { value: string }) =>
    value.trim() ? undefined : t("form.required");
  const browserLanguage = LANGUAGES.find((language) => language === i18n.resolvedLanguage);

  const form = useForm({
    defaultValues: {
      name: "",
      username: "",
      email: "",
      password: "",
      language: (browserLanguage ?? FALLBACK_LANGUAGE) as Language,
    },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        const { data } = await runSetup({ body: { code, ...value }, throwOnError: true });
        // From now on the setup is closed; the page must not think otherwise.
        await queryClient.invalidateQueries();
        await navigate({
          to: "/check-mail",
          search: { for: "verify" },
          state: { email: data.data.email },
        });
      } catch (error) {
        if (waitIfLimited(error, wait)) return;
        const failure = errorCode(error);
        if (failure === "setup_code_invalid") return onCodeInvalid(translateError(failure));
        if (failure === "setup_done") return void navigate({ to: "/sign-in" });
        if (!applyIssues(formApi, error, issueText)) setFormError(translateError(failure));
      }
    },
  });

  return (
    <AuthPage>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <AuthHead
          step={t("auth.setup.step2")}
          title={t("auth.setup.accountTitle")}
          text={t("auth.setup.accountText")}
        />
        <form.Field name="name" validators={{ onSubmit: required }}>
          {(field) => (
            <TextField field={field} label={t("auth.setup.name")} autoComplete="name" autoFocus />
          )}
        </form.Field>
        <form.Field name="username" validators={{ onSubmit: required }}>
          {(field) => (
            <TextField
              field={field}
              label={t("auth.setup.username")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
          )}
        </form.Field>
        <form.Field name="email" validators={{ onSubmit: required }}>
          {(field) => (
            <TextField
              field={field}
              label={t("auth.setup.email")}
              description={t("auth.setup.emailHint")}
              type="email"
              autoComplete="email"
            />
          )}
        </form.Field>
        <form.Field name="password" validators={{ onSubmit: required }}>
          {(field) => (
            <TextField
              field={field}
              label={t("auth.setup.password")}
              description={t("auth.setup.passwordHint")}
              type="password"
              autoComplete="new-password"
              reveal
            />
          )}
        </form.Field>
        <form.Field name="language">
          {(field) => (
            <SelectField
              field={field}
              label={t("auth.setup.language")}
              options={LANGUAGES.map((language) => ({
                value: language,
                label: t(`language.${language}`),
              }))}
            />
          )}
        </form.Field>
        <FormError message={formError} />
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" className={MAIN_ACTION} disabled={submitting || wait.left > 0}>
              {wait.left > 0
                ? t("auth.signIn.submitIn", { seconds: wait.left })
                : t("auth.setup.submit")}
            </Button>
          )}
        </form.Subscribe>
      </form>
    </AuthPage>
  );
}
