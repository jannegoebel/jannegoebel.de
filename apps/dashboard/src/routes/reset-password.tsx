import { useForm } from "@tanstack/react-form";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, BackToSignIn, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { authRequest } from "@/lib/auth/auth-errors.ts";
import { useLinkToken } from "@/lib/auth/use-link-token.ts";
import { useCountdown, waitIfLimited } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/reset-password")({ component: ResetPasswordPage });

/** Codes that belong to the new password itself, under its field. */
const PASSWORD_ERRORS = new Set(["password_too_short", "password_too_long"]);

/** Where the link from "forgot password" leads. Saving signs out every device. */
function ResetPasswordPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const navigate = useNavigate();
  const token = useLinkToken("reset");
  const [formError, setFormError] = useState<string | null>(null);
  const wait = useCountdown();

  const form = useForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        await authRequest((fetchOptions) =>
          authClient.resetPassword({ newPassword: value.password, token: token!, fetchOptions }),
        );
        toast.success(t("auth.resetPassword.saved"), {
          description: t("auth.resetPassword.savedText"),
        });
        await navigate({ to: "/sign-in" });
      } catch (error) {
        const code = errorCode(error);
        if (code === "link_invalid") {
          return void navigate({ to: "/link-expired", search: { for: "reset" }, replace: true });
        }
        if (waitIfLimited(error, wait)) return;
        if (!PASSWORD_ERRORS.has(code)) return setFormError(translateError(code));
        formApi.setFieldMeta("password", (meta) => ({
          ...meta,
          errorMap: { ...meta.errorMap, onServer: translateError(code) },
        }));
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
        <AuthHead title={t("auth.resetPassword.title")} text={t("auth.resetPassword.text")} />
        <form.Field
          name="password"
          validators={{
            onSubmit: ({ value }) =>
              value.length >= 10 ? undefined : translateError("password_too_short"),
          }}
        >
          {(field) => (
            <TextField
              field={field}
              label={t("auth.resetPassword.password")}
              description={t("auth.resetPassword.hint")}
              type="password"
              autoComplete="new-password"
              reveal
              autoFocus
            />
          )}
        </form.Field>
        <FormError message={formError} />
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button
              type="submit"
              className={MAIN_ACTION}
              disabled={!token || submitting || wait.left > 0}
            >
              {wait.left > 0
                ? t("auth.signIn.submitIn", { seconds: wait.left })
                : t("auth.resetPassword.submit")}
            </Button>
          )}
        </form.Subscribe>
        <BackToSignIn />
      </form>
    </AuthPage>
  );
}
