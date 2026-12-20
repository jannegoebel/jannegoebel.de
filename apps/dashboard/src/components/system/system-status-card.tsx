import { useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, CircleX } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { selectData } from "@/lib/api/client.ts";
import { getStatusOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ServiceState } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** Version, commit and the services the API depends on. */
export function SystemStatusCard() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const status = useQuery({ ...getStatusOptions(), select: selectData });

  return (
    <Card data-testid="system-status">
      <CardHeader>
        <CardTitle>{t("system.title")}</CardTitle>
        <CardDescription>{t("system.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {status.isError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{translateError(errorCode(status.error))}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <p>{t("system.unavailable")}</p>
              <Button variant="outline" size="sm" onClick={() => void status.refetch()}>
                {t("system.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-2">
            <Row label={t("system.version")}>{status.data?.version}</Row>
            <Row label={t("system.commit")}>
              {status.data && (status.data.commit ?? t("system.commitUnknown"))}
            </Row>
            <Row label={t("system.mongodb")}>
              {status.data && <ServiceBadge state={status.data.mongodb} />}
            </Row>
            <Row label={t("system.redis")}>
              {status.data && <ServiceBadge state={status.data.redis} />}
            </Row>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

/** A term and its value; while loading, a skeleton in the shape of the value. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate">{children ?? <Skeleton className="h-5 w-24" />}</dd>
    </>
  );
}

function ServiceBadge({ state }: { state: ServiceState }) {
  const { t } = useTranslation();
  return state === "up" ? (
    <Badge variant="success">
      <CircleCheck aria-hidden />
      {t("system.up")}
    </Badge>
  ) : (
    <Badge variant="destructive">
      <CircleX aria-hidden />
      {t("system.down")}
    </Badge>
  );
}
