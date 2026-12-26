import { Check, LoaderCircle, RefreshCw, TriangleAlert } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/_shadcn/ui/popover.tsx";
import type { SaveProblem, SaveStatus as Status } from "@/lib/content/autosave.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** Why the draft is not saved, and what to do about it. */
type Trouble = { reason: string; title: string; text: ReactNode; action: ReactNode };

/**
 * Whether the draft is saved (design system: SaveStates): "Saving", "Saved", or "Not saved" with
 * the reason, a button that explains it. Before the first save it is empty.
 */
export function SaveStatus({
  status,
  describe,
  explaining,
  onExplaining,
  onRetry,
  onGo,
  onReload,
}: {
  status: Status;
  /** Field and problem in words. */
  describe: (problem: SaveProblem) => string;
  /** The explanation is open, e.g. because publishing had to save first. */
  explaining: boolean;
  onExplaining: (open: boolean) => void;
  onRetry: () => void;
  onGo: (problem: SaveProblem) => void;
  onReload: () => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();

  const act = (label: string, run: () => void, refresh = true) => (
    <Button
      variant="outline"
      size="sm"
      className="h-control-touch self-start md:h-control-sm"
      onClick={() => {
        onExplaining(false);
        run();
      }}
    >
      {refresh && <RefreshCw aria-hidden />}
      {label}
    </Button>
  );

  function troubleOf(): Trouble | null {
    switch (status.kind) {
      case "retrying": {
        const offline = status.code === "network_error";
        return {
          reason: t(offline ? "pages.editor.reasonOffline" : "pages.editor.reasonServer"),
          title: t(offline ? "pages.editor.offlineTitle" : "pages.editor.failedTitle"),
          text: (
            <>
              {!offline && `${translateError(status.code)} `}
              {t("pages.editor.keptHere")} <NextAttempt key={status.at} at={status.at} />
            </>
          ),
          action: act(t("pages.editor.tryNow"), onRetry),
        };
      }
      case "failed":
        return {
          reason: t("pages.editor.reasonServer"),
          title: t("pages.editor.failedTitle"),
          text: `${translateError(status.code)} ${t("pages.editor.keptHere")}`,
          action: act(t("pages.editor.tryNow"), onRetry),
        };
      case "invalid": {
        const count = status.problems.length;
        return {
          reason: t("pages.editor.reasonInvalid", { count }),
          title: t("pages.editor.invalidTitle", { count }),
          text: `${describe(status.problems[0]!)} ${t("pages.editor.invalidText")}`,
          action: act(t("pages.editor.toField"), () => onGo(status.problems[0]!), false),
        };
      }
      case "conflict":
        return {
          reason: t("pages.editor.conflictTitle"),
          title: t("pages.editor.conflictTitle"),
          text: t("pages.editor.conflictText"),
          action: act(t("pages.editor.reload"), onReload),
        };
      default:
        return null;
    }
  }
  const trouble = troubleOf();

  return (
    <span data-slot="save-status" className="flex items-center text-muted-foreground">
      {/* Only what is wrong is worth interrupting for: it saves at every pause. */}
      <span role="status" className="sr-only">
        {trouble && `${t("pages.editor.unsaved")}: ${trouble.reason}`}
      </span>
      {trouble ? (
        <Popover open={explaining} onOpenChange={onExplaining}>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="h-control-touch px-2 font-normal text-warning hover:text-warning aria-expanded:text-warning md:h-control-sm"
              />
            }
          >
            <TriangleAlert aria-hidden />
            <span>
              {t("pages.editor.unsaved")}
              <span className="hidden sm:inline"> · {trouble.reason}</span>
            </span>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-3">
            <PopoverTitle className="text-xs">{trouble.title}</PopoverTitle>
            <PopoverDescription>{trouble.text}</PopoverDescription>
            {trouble.action}
          </PopoverContent>
        </Popover>
      ) : (
        (status.kind === "saving" || status.kind === "saved") && (
          <span className="flex items-center gap-1.5 px-2">
            {status.kind === "saving" ? (
              <LoaderCircle
                aria-hidden
                className="size-3.5 animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Check aria-hidden className="size-3.5 text-success" />
            )}
            {t(status.kind === "saving" ? "pages.editor.saving" : "pages.editor.saved")}
          </span>
        )
      )}
    </span>
  );
}

/** "Next attempt in 15 s", counting down. */
function NextAttempt({ at }: { at: number }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return t("pages.editor.nextAttempt", { seconds: Math.max(0, Math.ceil((at - now) / 1000)) });
}
