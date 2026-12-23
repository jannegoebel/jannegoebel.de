import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { SettingRow } from "@/components/account/setting-row.tsx";
import { ROW_ACTION } from "@/components/account/sign-in-card.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  listApiKeysOptions,
  listApiKeysQueryKey,
  revokeApiKeyMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ApiKey } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** Every key with its beginning, when it was made and last used; revoking asks first. */
export function ApiKeysCard({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const queryClient = useQueryClient();
  const keys = useQuery({ ...listApiKeysOptions(), select: (result) => result.data });
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  const revoke = useMutation({
    ...revokeApiKeyMutation(),
    onSuccess: () => {
      setRevoking(null);
      toast.success(t("apiKeys.revoked"));
    },
    onError: (failure) => {
      setRevoking(null);
      setError(translateError(errorCode(failure)));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: listApiKeysQueryKey() }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("apiKeys.cardTitle")}</CardTitle>
        <CardDescription>{t("apiKeys.cardDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <FormError
          message={error ?? (keys.isError ? translateError(errorCode(keys.error)) : null)}
        />
        {keys.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : keys.data?.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground">{t("apiKeys.empty")}</p>
            <Button className="h-control-touch md:h-control" onClick={onCreate}>
              <Plus aria-hidden />
              {t("apiKeys.create")}
            </Button>
          </div>
        ) : (
          <div>
            {keys.data?.map((key) => (
              <ApiKeyRow
                key={key.id}
                apiKey={key}
                onRevoke={() => {
                  setError(null);
                  setRevoking(key);
                }}
              />
            ))}
          </div>
        )}
      </CardContent>
      <ActionDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={t("apiKeys.revokeTitle", { name: revoking?.name })}
        description={t("apiKeys.revokeText")}
        action={t("apiKeys.revoke")}
        destructive
        busy={revoke.isPending}
        onAction={() => revoking && revoke.mutate({ path: { id: revoking.id } })}
      />
    </Card>
  );
}

function ApiKeyRow({ apiKey, onRevoke }: { apiKey: ApiKey; onRevoke: () => void }) {
  const { t } = useTranslation();
  const { date, recent } = useDateFormat();
  const used = apiKey.lastUsedAt
    ? t("apiKeys.lastUsed", { time: recent(apiKey.lastUsedAt) })
    : t("apiKeys.neverUsed");
  return (
    <SettingRow
      icon={<KeyRound />}
      title={apiKey.name}
      badge={<code className="text-muted-foreground">{apiKey.prefix}…</code>}
      text={`${t("apiKeys.created", { date: date(apiKey.createdAt) })} · ${used}`}
      action={
        <Button
          variant="outline"
          className={ROW_ACTION}
          aria-label={t("apiKeys.revokeLabel", { name: apiKey.name })}
          onClick={onRevoke}
        >
          {t("apiKeys.revoke")}
        </Button>
      }
    />
  );
}
