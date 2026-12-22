import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Checkbox } from "@/components/_shadcn/ui/checkbox.tsx";
import { Label } from "@/components/_shadcn/ui/label.tsx";
import { AuthHead, AuthPage, BackToSignIn, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { CODE_LENGTH, CodeField } from "@/components/form/code-field.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { ApiError, errorCode } from "@/lib/api/api-error.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { authRequest } from "@/lib/auth/auth-errors.ts";
import { returnToSearch, safeReturnTo } from "@/lib/auth/return-to.ts";
import { currentUser, sessionChanged } from "@/lib/auth/session.ts";
import { useCountdown } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** A new code can be asked for this long after the last one; the API allows no sooner. */
const RESEND_SECONDS = 30;

/** Codes that belong to the code itself, under the cells; the others go above the button. */
const CODE_ERRORS = new Set(["code_invalid", "code_expired", "code_attempts_exceeded"]);

export const Route = createFileRoute("/sign-in/code")({
  validateSearch: returnToSearch,
  beforeLoad: async ({ context, search }) => {
    if (await currentUser(context.queryClient)) {
      throw redirect({ href: safeReturnTo(search.returnTo) });
    }
  },
  component: SignInCodePage,
});

/** The second factor: the code from the mail, after the password. The sign-in page sent it. */
function SignInCodePage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { returnTo } = Route.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const resend = useCountdown(RESEND_SECONDS);
  const wait = useCountdown();

  const showError = (error: unknown) => {
    if (error instanceof ApiError && error.code === "rate_limited" && error.retryAfter) {
      wait.start(error.retryAfter);
      return;
    }
    const code = errorCode(error);
    if (!CODE_ERRORS.has(code)) return setFormError(translateError(code));
    form.setFieldValue("code", "");
    form.setFieldMeta("code", (meta) => ({
      ...meta,
      errorMap: { ...meta.errorMap, onServer: translateError(code) },
    }));
  };

  const form = useForm({
    defaultValues: { code: "", trustDevice: false },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        await authRequest((fetchOptions) =>
          authClient.twoFactor.verifyOtp({
            code: value.code,
            trustDevice: value.trustDevice,
            fetchOptions,
          }),
        );
        await sessionChanged(queryClient);
        await router.navigate({ href: safeReturnTo(returnTo) });
      } catch (error) {
        showError(error);
      }
    },
  });

  const sendAgain = async () => {
    setFormError(null);
    try {
      await authRequest((fetchOptions) => authClient.twoFactor.sendOtp({ fetchOptions }));
      resend.start(RESEND_SECONDS);
    } catch (error) {
      showError(error);
    }
  };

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
        <AuthHead title={t("auth.code.title")} text={t("auth.code.text")} />
        <form.Field
          name="code"
          validators={{
            onSubmit: ({ value }) =>
              value.length === CODE_LENGTH ? undefined : t("auth.code.incomplete"),
          }}
        >
          {(field) => (
            <CodeField
              field={field}
              label={t("auth.code.label")}
              onComplete={() => void form.handleSubmit()}
            />
          )}
        </form.Field>
        <form.Field name="trustDevice">
          {(field) => (
            <Label className="gap-2 text-xs">
              <Checkbox
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
              {t("auth.code.trust")}
            </Label>
          )}
        </form.Field>
        <FormError message={formError} />
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" className={MAIN_ACTION} disabled={submitting || wait.left > 0}>
              {wait.left > 0
                ? t("auth.signIn.submitIn", { seconds: wait.left })
                : t("auth.signIn.submit")}
            </Button>
          )}
        </form.Subscribe>
        <Button
          type="button"
          variant="outline"
          className={MAIN_ACTION}
          disabled={resend.left > 0}
          onClick={() => void sendAgain()}
        >
          {resend.left > 0
            ? t("auth.code.resendIn", { seconds: resend.left })
            : t("auth.code.resend")}
        </Button>
        <BackToSignIn />
      </form>
    </AuthPage>
  );
}
