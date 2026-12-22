import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, BackToSignIn, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { confirmEmail } from "@/lib/api/internal/sdk.gen.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { authRequest } from "@/lib/auth/auth-errors.ts";
import { emailInVerificationToken } from "@/lib/auth/links.ts";
import { sessionChanged } from "@/lib/auth/session.ts";
import { useLinkToken } from "@/lib/auth/use-link-token.ts";
import { useCountdown, waitIfLimited } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/verify-email")({ component: VerifyEmailPage });

/**
 * Where the link to confirm the address leads. The link alone is not enough: had the address a
 * typo, it went to someone else, who could otherwise take over the account. Afterwards the same
 * password signs in.
 */
function VerifyEmailPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const token = useLinkToken("verify");
  const email = token ? emailInVerificationToken(token) : null;
  const [formError, setFormError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const wait = useCountdown();

  const form = useForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        await confirmEmail({
          body: { token: token!, password: value.password },
          throwOnError: true,
        });
      } catch (error) {
        if (waitIfLimited(error, wait)) return;
        const code = errorCode(error);
        if (code !== "email_verification_failed") return setFormError(translateError(code));
        setFailed(true);
        formApi.setFieldMeta("password", (meta) => ({
          ...meta,
          errorMap: { ...meta.errorMap, onServer: translateError(code) },
        }));
        return;
      }
      // Confirmed. Signing in with the same password may still ask for a code.
      try {
        const result = await authRequest((fetchOptions) =>
          authClient.signIn.email({ email: email!, password: value.password, fetchOptions }),
        );
        if (result && "twoFactorRedirect" in result && result.twoFactorRedirect) {
          await authRequest((fetchOptions) => authClient.twoFactor.sendOtp({ fetchOptions }));
          return void navigate({ to: "/sign-in/code" });
        }
        await sessionChanged(queryClient);
        await navigate({ to: "/" });
      } catch {
        await navigate({ to: "/sign-in" });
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
          icon={MailCheck}
          title={t("auth.verifyEmail.title")}
          text={t("auth.verifyEmail.text")}
        />
        {/* So that a password manager offers the password of this account. */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={email ?? ""}
          readOnly
          hidden
        />
        <form.Field
          name="password"
          validators={{ onSubmit: ({ value }) => (value ? undefined : t("form.required")) }}
        >
          {(field) => (
            <TextField
              field={field}
              label={t("auth.verifyEmail.password")}
              type="password"
              autoComplete="current-password"
              reveal
              autoFocus
            />
          )}
        </form.Field>
        {failed && (
          <Link
            to="/request-link"
            search={{ for: "verify" }}
            state={{ email: email ?? undefined }}
            className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}
          >
            {t("auth.verifyEmail.newLink")}
          </Link>
        )}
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
                : t("auth.verifyEmail.submit")}
            </Button>
          )}
        </form.Subscribe>
        <BackToSignIn />
      </form>
    </AuthPage>
  );
}
