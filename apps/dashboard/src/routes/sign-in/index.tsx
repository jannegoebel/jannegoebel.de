import { useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { Link as LinkIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { ApiError, errorCode } from "@/lib/api/api-error.ts";
import { getSignInMethodsOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { authRequest, googleError } from "@/lib/auth/auth-errors.ts";
import { safeReturnTo, signInSearch } from "@/lib/auth/return-to.ts";
import { currentUser, sessionChanged, setupIsOpen } from "@/lib/auth/session.ts";
import { useCountdown } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/sign-in/")({
  validateSearch: signInSearch,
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
  const { returnTo, error: googleReason } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(
    googleReason ? translateError(googleError(googleReason)) : null,
  );
  const methods = useQuery({ ...getSignInMethodsOptions(), select: (result) => result.data });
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
        <Separator />
        <form.Subscribe selector={(state) => state.values.identifier}>
          {(identifier) => (
            <>
              {/* An address typed above is filled in there; a username is not. */}
              <Link
                to="/request-link"
                search={{ for: "magic" }}
                state={{ email: identifier.includes("@") ? identifier.trim() : undefined }}
                className={cn(buttonVariants({ variant: "outline" }), MAIN_ACTION)}
              >
                <LinkIcon aria-hidden />
                {t("auth.signIn.magicLink")}
              </Link>
              {methods.data?.google && (
                <Button
                  type="button"
                  variant="outline"
                  className={MAIN_ACTION}
                  onClick={() => void signInWithGoogle(returnTo)}
                >
                  {t("auth.signIn.google")}
                </Button>
              )}
              <Link
                to="/request-link"
                search={{ for: "reset" }}
                state={{ email: identifier.includes("@") ? identifier.trim() : undefined }}
                className={cn(buttonVariants({ variant: "link" }), "self-center")}
              >
                {t("auth.signIn.forgot")}
              </Link>
            </>
          )}
        </form.Subscribe>
      </form>
    </AuthPage>
  );
}

/** "or", between signing in with the password and the other ways. */
function Separator() {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-muted-foreground">
      <span className="h-px bg-border" />
      {t("auth.signIn.or")}
      <span className="h-px bg-border" />
    </div>
  );
}

/**
 * Leaves for Google. Back from there, the API sends the browser on to the page it was meant for,
 * or here with the reason in `?error=`.
 */
async function signInWithGoogle(returnTo: string | undefined) {
  const { origin } = window.location;
  await authClient.signIn.social({
    provider: "google",
    callbackURL: `${origin}${safeReturnTo(returnTo)}`,
    errorCallbackURL: `${origin}/sign-in`,
  });
}
