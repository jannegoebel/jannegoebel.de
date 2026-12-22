import { useForm } from "@tanstack/react-form";
import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, BackToSignIn, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { type LinkKind, linkKind } from "@/lib/auth/links.ts";
import { sendLink } from "@/lib/auth/send-link.ts";
import { useCountdown, waitIfLimited } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/request-link")({
  validateSearch: (search): { for: LinkKind } => ({ for: linkKind(search.for) ?? "magic" }),
  component: RequestLinkPage,
});

/** Asks for a link by mail: to sign in, for a new password, or to confirm the address. */
function RequestLinkPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const navigate = useNavigate();
  const { for: kind } = Route.useSearch();
  // An address from the sign-in field is filled in; a username is not.
  const known = useRouterState({ select: (state) => state.location.state.email });
  const [formError, setFormError] = useState<string | null>(null);
  const wait = useCountdown();

  const form = useForm({
    defaultValues: { email: known?.includes("@") ? known : "" },
    onSubmit: async ({ value }) => {
      setFormError(null);
      const email = value.email.trim();
      try {
        await sendLink(kind, email);
        await navigate({ to: "/check-mail", search: { for: kind }, state: { email } });
      } catch (error) {
        if (!waitIfLimited(error, wait)) setFormError(translateError(errorCode(error)));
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
          title={t(`auth.requestLink.${kind}Title`)}
          text={t(`auth.requestLink.${kind}Text`)}
        />
        <form.Field
          name="email"
          validators={{
            onSubmit: ({ value }) =>
              value.includes("@") ? undefined : t("form.issues.invalid_format"),
          }}
        >
          {(field) => (
            <TextField
              field={field}
              label={t("auth.requestLink.email")}
              type="email"
              autoComplete="email"
              autoFocus
            />
          )}
        </form.Field>
        <FormError message={formError} />
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" className={MAIN_ACTION} disabled={submitting || wait.left > 0}>
              <Mail aria-hidden />
              {wait.left > 0
                ? t("auth.requestLink.submitIn", { seconds: wait.left })
                : t("auth.requestLink.submit")}
            </Button>
          )}
        </form.Subscribe>
        <BackToSignIn />
      </form>
    </AuthPage>
  );
}
