import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getMeQueryKey,
  listMySessionsQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Me } from "@/lib/api/internal/types.gen.ts";
import { authClient } from "@/lib/auth/auth-client.ts";
import { authRequest } from "@/lib/auth/auth-errors.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { ActionDialog } from "./action-dialog.tsx";
import { useFreshSignIn } from "./fresh-sign-in.tsx";
import { SettingRow } from "./setting-row.tsx";

/** Buttons in rows: touch size below md. */
export const ROW_ACTION = "h-control-touch md:h-control-sm";

type Change = "password" | "enableCode" | "disableCode" | "unlinkGoogle";

/** Password, code by email and Google. Every change needs a fresh sign-in. */
export function SignInCard({ me }: { me: Me }) {
  const { t } = useTranslation();
  const { date } = useDateFormat();
  const fresh = useFreshSignIn();
  const [open, setOpen] = useState<Change | null>(null);
  const close = () => setOpen(null);
  const start = (change: Change) => fresh.guard(() => setOpen(change));
  // Asked once more by the API, e.g. after an hour on the open page.
  const stale = () => {
    close();
    fresh.stale();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("account.signIn.title")}</CardTitle>
        <CardDescription>{t("account.signIn.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <SettingRow
          title={t("account.signIn.password")}
          text={
            me.password
              ? t("account.signIn.passwordChanged", { date: date(me.password.changedAt) })
              : t("account.signIn.noPassword")
          }
          action={
            <Button variant="outline" className={ROW_ACTION} onClick={() => start("password")}>
              {t("account.signIn.changePassword")}
            </Button>
          }
        />
        <SettingRow
          title={t("account.signIn.code")}
          badge={
            <Badge variant={me.secondFactor ? "success" : "warning"}>
              {t(me.secondFactor ? "account.signIn.on" : "account.signIn.off")}
            </Badge>
          }
          text={t("account.signIn.codeText")}
          action={
            <Button
              variant="outline"
              className={ROW_ACTION}
              onClick={() => start(me.secondFactor ? "disableCode" : "enableCode")}
            >
              {t(me.secondFactor ? "account.signIn.disable" : "account.signIn.enable")}
            </Button>
          }
        />
        {/* Without a Google client on the server, Google appears nowhere. */}
        {me.google && (
          <SettingRow
            title={t("account.signIn.google")}
            badge={
              me.google.linkedAt ? (
                <Badge variant="success">{t("account.signIn.linked")}</Badge>
              ) : undefined
            }
            text={
              me.google.linkedAt
                ? t("account.signIn.linkedAt", { date: date(me.google.linkedAt) })
                : t("account.signIn.notLinked")
            }
            action={
              <Button
                variant="outline"
                className={ROW_ACTION}
                onClick={() =>
                  me.google?.linkedAt ? start("unlinkGoogle") : fresh.guard(() => void linkGoogle())
                }
              >
                {t(me.google.linkedAt ? "account.signIn.unlink" : "account.signIn.link")}
              </Button>
            }
          />
        )}
      </CardContent>
      <PasswordDialog open={open === "password"} onClose={close} onStale={stale} />
      <CodeDialog
        open={open === "enableCode" || open === "disableCode"}
        enable={open === "enableCode"}
        onClose={close}
        onStale={stale}
      />
      <UnlinkGoogleDialog open={open === "unlinkGoogle"} onClose={close} onStale={stale} />
      {fresh.dialog}
    </Card>
  );
}

/** To Google and back to the account page, which then shows the account as linked. */
async function linkGoogle() {
  const back = `${window.location.origin}/account`;
  await authClient.linkSocial({ provider: "google", callbackURL: back, errorCallbackURL: back });
}

type DialogProps = { open: boolean; onClose: () => void; onStale: () => void };

/** What changed about signing in, read again: the account and its sessions. */
function useRefresh() {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: getMeQueryKey() });
    await queryClient.invalidateQueries({ queryKey: listMySessionsQueryKey() });
  };
}

/**
 * Puts a failure where it belongs: under the field it is about, into a new sign-in for
 * `session_not_fresh`, or above the actions.
 */
function useFailure(onStale: () => void, setFormError: (message: string | null) => void) {
  const translateError = useTranslateError();
  return (
    error: unknown,
    fields: Record<string, (message: string) => void>,
    byCode: Record<string, string> = {},
  ) => {
    const code = errorCode(error);
    if (code === "session_not_fresh") return onStale();
    const field = byCode[code];
    if (field && fields[field]) return fields[field](translateError(code));
    setFormError(translateError(code));
  };
}

function PasswordDialog({ open, onClose, onStale }: DialogProps) {
  const { t } = useTranslation();
  const refresh = useRefresh();
  const [formError, setFormError] = useState<string | null>(null);
  const fail = useFailure(onStale, setFormError);

  const form = useForm({
    defaultValues: { current: "", next: "" },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      const onField = (name: "current" | "next") => (message: string) =>
        formApi.setFieldMeta(name, (meta) => ({
          ...meta,
          errorMap: { ...meta.errorMap, onServer: message },
        }));
      try {
        await authRequest((fetchOptions) =>
          authClient.changePassword({
            currentPassword: value.current,
            newPassword: value.next,
            fetchOptions,
          }),
        );
        formApi.reset();
        onClose();
        toast.success(t("account.password.done"), { description: t("account.password.doneText") });
        await refresh();
      } catch (error) {
        fail(
          error,
          { current: onField("current"), next: onField("next") },
          { password_wrong: "current", password_too_short: "next", password_too_long: "next" },
        );
      }
    },
  });

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          form.reset();
          setFormError(null);
          onClose();
        }
      }}
      title={t("account.password.title")}
      description={t("account.password.text")}
      action={t("account.password.submit")}
      onAction={() => void form.handleSubmit()}
    >
      <input type="text" name="username" autoComplete="username" hidden readOnly />
      <form.Field
        name="current"
        validators={{ onSubmit: ({ value }) => (value ? undefined : t("form.required")) }}
      >
        {(field) => (
          <TextField
            field={field}
            label={t("account.password.current")}
            type="password"
            autoComplete="current-password"
            autoFocus
          />
        )}
      </form.Field>
      <form.Field
        name="next"
        validators={{
          onSubmit: ({ value }) => (value.length >= 10 ? undefined : t("account.password.hint")),
        }}
      >
        {(field) => (
          <TextField
            field={field}
            label={t("account.password.new")}
            description={t("account.password.hint")}
            type="password"
            autoComplete="new-password"
            reveal
          />
        )}
      </form.Field>
      <FormError message={formError} />
    </ActionDialog>
  );
}

function CodeDialog({ open, enable, onClose, onStale }: DialogProps & { enable: boolean }) {
  const { t } = useTranslation();
  const refresh = useRefresh();
  const [formError, setFormError] = useState<string | null>(null);
  const fail = useFailure(onStale, setFormError);

  const form = useForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        const { password } = value;
        if (enable) {
          await authRequest((fetchOptions) =>
            authClient.twoFactor.enable({ password, fetchOptions }),
          );
        } else {
          await authRequest((fetchOptions) =>
            authClient.twoFactor.disable({ password, fetchOptions }),
          );
        }
        formApi.reset();
        onClose();
        toast.success(t(enable ? "account.code.enabled" : "account.code.disabled"));
        await refresh();
      } catch (error) {
        fail(
          error,
          {
            password: (message) =>
              formApi.setFieldMeta("password", (meta) => ({
                ...meta,
                errorMap: { ...meta.errorMap, onServer: message },
              })),
          },
          { password_wrong: "password" },
        );
      }
    },
  });

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          form.reset();
          setFormError(null);
          onClose();
        }
      }}
      title={t(enable ? "account.code.enableTitle" : "account.code.disableTitle")}
      description={t(enable ? "account.code.enableText" : "account.code.disableText")}
      action={t(enable ? "account.signIn.enable" : "account.signIn.disable")}
      destructive={!enable}
      onAction={() => void form.handleSubmit()}
    >
      <input type="text" name="username" autoComplete="username" hidden readOnly />
      <form.Field
        name="password"
        validators={{ onSubmit: ({ value }) => (value ? undefined : t("form.required")) }}
      >
        {(field) => (
          <TextField
            field={field}
            label={t("account.code.password")}
            type="password"
            autoComplete="current-password"
            autoFocus
          />
        )}
      </form.Field>
      <FormError message={formError} />
    </ActionDialog>
  );
}

function UnlinkGoogleDialog({ open, onClose, onStale }: DialogProps) {
  const { t } = useTranslation();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fail = useFailure(onStale, setFormError);

  const unlink = async () => {
    setBusy(true);
    setFormError(null);
    try {
      // Only Google can be unlinked; the API finds its account itself.
      await authRequest((fetchOptions) =>
        authClient.$fetch<{ status: boolean }>("/unlink-account", {
          method: "POST",
          body: { providerId: "google" },
          ...fetchOptions,
        }),
      );
      onClose();
      toast.success(t("account.google.unlinked"));
      await refresh();
    } catch (error) {
      fail(error, {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t("account.google.unlinkTitle")}
      description={t("account.google.unlinkText")}
      action={t("account.signIn.unlink")}
      destructive
      busy={busy}
      onAction={() => void unlink()}
    >
      <FormError message={formError} />
    </ActionDialog>
  );
}
