import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { authClient } from "@/lib/auth/auth-client.ts";
import { ActionDialog } from "./action-dialog.tsx";

/** Asks to sign in again (design system: FreshSignIn) and comes back to the account page. */
export function FreshSignInDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // A new sign-in means a new session: this one ends, and the sign-in page leads back here.
  const signInAgain = async () => {
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/sign-in", search: { returnTo: "/account" } });
  };
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("account.fresh.title")}
      description={t("account.fresh.text")}
      action={t("account.fresh.submit")}
      onAction={() => void signInAgain()}
    />
  );
}
