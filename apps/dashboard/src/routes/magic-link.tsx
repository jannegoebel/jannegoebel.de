import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { AuthHead, AuthPage, BackToSignIn, MAIN_ACTION } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { authRequest } from "@/lib/auth/auth-errors.ts";
import { sessionChanged } from "@/lib/auth/session.ts";
import { useLinkToken } from "@/lib/auth/use-link-token.ts";
import { useCountdown, waitIfLimited } from "@/lib/form/use-countdown.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/magic-link")({ component: MagicLinkPage });

/**
 * Where the magic link leads. It signs in only with the click: a link scanner in the mailbox opens
 * the address, but does not click, and so does not use up the link.
 */
function MagicLinkPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const token = useLinkToken("magic");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wait = useCountdown();

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await authRequest((fetchOptions) =>
        authClient.magicLink.verify({ query: { token: token! }, fetchOptions }),
      );
      await sessionChanged(queryClient);
      await navigate({ to: "/" });
    } catch (failure) {
      const code = errorCode(failure);
      if (code === "link_invalid") {
        return void navigate({ to: "/link-expired", search: { for: "magic" }, replace: true });
      }
      if (!waitIfLimited(failure, wait)) setError(translateError(code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthPage>
      <AuthHead icon={LogIn} title={t("auth.magicLink.title")} text={t("auth.magicLink.text")} />
      <FormError message={error} />
      <Button
        className={MAIN_ACTION}
        disabled={!token || busy || wait.left > 0}
        onClick={() => void signIn()}
      >
        {wait.left > 0
          ? t("auth.signIn.submitIn", { seconds: wait.left })
          : t("auth.magicLink.submit")}
      </Button>
      <BackToSignIn />
    </AuthPage>
  );
}
