import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, BackToSignIn, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { sendLink } from "@/lib/auth/send-link.ts";
import { type LinkKind, linkKind } from "@/lib/auth/links.ts";
import { useCountdown, waitIfLimited } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** A mail can go to the same person once a minute; the API keeps to that, too. */
export const RESEND_SECONDS = 60;

export const Route = createFileRoute("/check-mail")({
  validateSearch: (search): { for: LinkKind } => ({ for: linkKind(search.for) ?? "magic" }),
  component: CheckMailPage,
});

/** After a mail was asked for. The answer is the same whether the address has an account or not. */
function CheckMailPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { for: kind } = Route.useSearch();
  const email = useRouterState({ select: (state) => state.location.state.email });
  const resend = useCountdown(RESEND_SECONDS);
  const [error, setError] = useState<string | null>(null);

  const sendAgain = async () => {
    setError(null);
    try {
      await sendLink(kind, email!);
      resend.start(RESEND_SECONDS);
    } catch (failure) {
      if (!waitIfLimited(failure, resend)) setError(translateError(errorCode(failure)));
    }
  };

  return (
    <AuthPage>
      <AuthHead
        icon={MailCheck}
        title={t("auth.checkMail.title")}
        text={t(`auth.checkMail.${kind}`, { email })}
      />
      <FormError message={error} />
      {/* Without the address, e.g. in a new tab, there is nothing to send again. */}
      {email && (
        <Button
          variant="outline"
          className={MAIN_ACTION}
          disabled={resend.left > 0}
          onClick={() => void sendAgain()}
        >
          {resend.left > 0
            ? t("auth.checkMail.resendIn", { seconds: resend.left })
            : t("auth.checkMail.resend")}
        </Button>
      )}
      <BackToSignIn />
    </AuthPage>
  );
}
