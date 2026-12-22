import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { ApiError, errorCode } from "@/lib/api/api-error.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { authRequest } from "@/lib/auth/auth-errors.ts";
import { returnToSearch, safeReturnTo } from "@/lib/auth/return-to.ts";
import { currentUser, sessionChanged, setupIsOpen } from "@/lib/auth/session.ts";
import { useCountdown } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/sign-in/")({
  validateSearch: returnToSearch,
  beforeLoad: async ({ context, search }) => {
    if (await currentUser(context.queryClient)) {
      throw redirect({ href: safeReturnTo(search.returnTo) });
    }
    if (await setupIsOpen(context.queryClient)) throw redirect({ to: "/setup" });
  },
  component: SignInPage,
});

function SignInPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { returnTo } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const wait = useCountdown();
  const required = ({ value }: { value: string }) =>
    value.trim() ? undefined : t("form.required");

  const form = useForm({
    defaultValues: { identifier: "", password: "" },
    onSubmit: async ({ value }) => {
      setFormError(null);
      const identifier = value.identifier.trim();
      try {
        // One field for both: an address has an @, a username cannot.
        const result = await authRequest((fetchOptions) =>
          identifier.includes("@")
            ? authClient.signIn.email({ email: identifier, password: value.password, fetchOptions })
            : authClient.signIn.username({
                username: identifier,
                password: value.password,
                fetchOptions,
              }),
        );
        if (result && "twoFactorRedirect" in result && result.twoFactorRedirect) {
          await authRequest((fetchOptions) => authClient.twoFactor.sendOtp({ fetchOptions }));
          await navigate({ to: "/sign-in/code", search: { returnTo } });
          return;
        }
        await sessionChanged(queryClient);
        await router.navigate({ href: safeReturnTo(returnTo) });
      } catch (error) {
        // The button counts down instead of failing again.
        if (error instanceof ApiError && error.code === "rate_limited" && error.retryAfter) {
          return wait.start(error.retryAfter);
        }
        setFormError(translateError(errorCode(error)));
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
        <AuthHead title={t("auth.signIn.title")} />
        <form.Field name="identifier" validators={{ onSubmit: required }}>
          {(field) => (
            <TextField
              field={field}
              label={t("auth.signIn.identifier")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          )}
        </form.Field>
        <form.Field name="password" validators={{ onSubmit: required }}>
          {(field) => (
            <TextField
              field={field}
              label={t("auth.signIn.password")}
              type="password"
              autoComplete="current-password"
            />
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
      </form>
    </AuthPage>
  );
}
