import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Smartphone } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  endMySessionMutation,
  endOtherSessionsMutation,
  listMySessionsOptions,
  listMySessionsQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { AccountSession } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { ActionDialog } from "./action-dialog.tsx";
import { isMobile, useDeviceName } from "./device-name.ts";
import { SettingRow } from "./setting-row.tsx";
import { ROW_ACTION } from "./sign-in-card.tsx";

/** Where the User is signed in, this device first. Ending one needs no fresh sign-in. */
export function SessionsCard() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const queryClient = useQueryClient();
  const sessions = useQuery({ ...listMySessionsOptions(), select: (result) => result.data });
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: listMySessionsQueryKey() });

  const endOne = useMutation({
    ...endMySessionMutation(),
    onSuccess: () => toast.success(t("account.sessions.ended")),
    onError: (failure) => setError(translateError(errorCode(failure))),
    onSettled: refresh,
  });
  const endOthers = useMutation({
    ...endOtherSessionsMutation(),
    onSuccess: ({ data }) => {
      setAsking(false);
      toast.success(t("account.sessions.endedOthers", { count: data.ended }));
    },
    onError: (failure) => setError(translateError(errorCode(failure))),
    onSettled: refresh,
  });
  const others = sessions.data?.filter(({ current }) => !current) ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("account.sessions.title")}</CardTitle>
        <CardDescription>{t("account.sessions.description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <FormError
          message={error ?? (sessions.isError ? translateError(errorCode(sessions.error)) : null)}
        />
        {sessions.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          <div>
            {sessions.data?.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                ending={endOne.isPending && endOne.variables?.path.id === session.id}
                onEnd={() => {
                  setError(null);
                  endOne.mutate({ path: { id: session.id } });
                }}
              />
            ))}
          </div>
        )}
      </CardContent>
      {others.length > 0 && (
        <CardFooter>
          <Button
            variant="destructive"
            className="h-control-touch md:h-control"
            onClick={() => setAsking(true)}
          >
            {t("account.sessions.endOthers")}
          </Button>
        </CardFooter>
      )}
      <ActionDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("account.sessions.endOthersTitle")}
        description={t("account.sessions.endOthersText")}
        action={t("account.sessions.end")}
        destructive
        busy={endOthers.isPending}
        onAction={() => {
          setError(null);
          endOthers.mutate({});
        }}
      />
    </Card>
  );
}

function SessionRow({
  session,
  ending,
  onEnd,
}: {
  session: AccountSession;
  ending: boolean;
  onEnd: () => void;
}) {
  const { t } = useTranslation();
  const { recent } = useDateFormat();
  const deviceName = useDeviceName();
  const name = deviceName(session.device);
  const when = session.current ? t("account.sessions.now") : recent(session.lastActiveAt);
  return (
    <SettingRow
      icon={isMobile(session.device) ? <Smartphone /> : <Monitor />}
      title={name}
      badge={
        session.current ? <Badge variant="secondary">{t("account.sessions.current")}</Badge> : null
      }
      text={session.network ? `${when} · ${session.network}` : when}
      action={
        session.current ? undefined : (
          <Button
            variant="outline"
            className={ROW_ACTION}
            aria-label={t("account.sessions.endLabel", { device: name })}
            disabled={ending}
            onClick={onEnd}
          >
            {t("account.sessions.end")}
          </Button>
        )
      }
    />
  );
}
