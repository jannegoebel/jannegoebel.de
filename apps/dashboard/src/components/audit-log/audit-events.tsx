import { CircleCheck, CircleX } from "lucide-react";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Card, CardContent } from "@/components/_shadcn/ui/card.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/_shadcn/ui/table.tsx";
import type { AuditEvent, AuditOutcome } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslation } from "react-i18next";
import { useEventText } from "./event-text.ts";

const NONE = "–";

/** From md a table over the width, below a list in a card. Both are in the page; CSS picks one. */
export function AuditEvents({ events }: { events: AuditEvent[] }) {
  return (
    <>
      <AuditTable events={events} />
      <AuditList events={events} />
    </>
  );
}

function AuditTable({ events }: { events: AuditEvent[] }) {
  const { t } = useTranslation();
  const { dateTime } = useDateFormat();
  const text = useEventText();
  return (
    <div className="hidden bg-card ring-1 ring-card-ring md:block">
      <Table>
        <TableHeader>
          <TableRow className="border-0 hover:bg-transparent">
            {(["time", "event", "method", "device", "network", "outcome"] as const).map(
              (column) => (
                <TableHead key={column} className="bg-muted text-muted-foreground">
                  {t(`auditLog.${column}`)}
                </TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.map((event) => (
            <TableRow key={event.id} className="border-0 border-t hover:bg-transparent">
              <TableCell className="h-11 tabular-nums">{dateTime(event.at)}</TableCell>
              <TableCell className="h-11">{text.title(event.type, event.outcome)}</TableCell>
              <TableCell className="h-11">{text.method(event.method) ?? NONE}</TableCell>
              <TableCell className="h-11">{text.device(event.device)}</TableCell>
              <TableCell className="h-11 tabular-nums">{event.network ?? NONE}</TableCell>
              <TableCell className="h-11">
                <OutcomeBadge outcome={event.outcome} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function AuditList({ events }: { events: AuditEvent[] }) {
  const { dateTime } = useDateFormat();
  const text = useEventText();
  return (
    <Card size="sm" className="md:hidden">
      <CardContent>
        <ul>
          {events.map((event) => (
            <li
              key={event.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 border-t py-3 first:border-t-0 first:pt-0 last:pb-0"
            >
              <p className="type-ui">{text.title(event.type, event.outcome)}</p>
              <OutcomeBadge outcome={event.outcome} />
              <p className="col-span-full wrap-anywhere text-muted-foreground">
                {[dateTime(event.at), text.method(event.method)].filter(Boolean).join(" · ")}
                <br />
                {[text.device(event.device), event.network].filter(Boolean).join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** A word and an icon, never colour alone. */
function OutcomeBadge({ outcome }: { outcome: AuditOutcome }) {
  const text = useEventText();
  const succeeded = outcome === "succeeded";
  return (
    <Badge variant={succeeded ? "success" : "destructive"}>
      {succeeded ? <CircleCheck aria-hidden /> : <CircleX aria-hidden />}
      {text.outcome(outcome)}
    </Badge>
  );
}
