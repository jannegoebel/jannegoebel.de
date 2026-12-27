import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/_shadcn/utils.ts";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/_shadcn/ui/dialog.tsx";

/**
 * A question or a short form in a dialog (design system: Dialog). The title asks, the text tells
 * what follows; the main action comes last, on the phone at the top. A destructive one never has
 * the focus first: Cancel comes before it.
 */
export function ActionDialog({
  open,
  onOpenChange,
  title,
  description,
  cancel,
  action,
  destructive = false,
  busy = false,
  onAction,
  children,
  className,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** What not doing it means, if "Cancel" does not say it. */
  cancel?: string;
  action: string;
  destructive?: boolean;
  busy?: boolean;
  /** Runs on the main action, also when a field inside is sent with Enter. */
  onAction: () => void;
  children?: ReactNode;
  /** E.g. a wider dialog for choices side by side. */
  className?: string;
  /** Where the focus goes on closing, if what opened it is gone by then. */
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        finalFocus={finalFocus}
        className={cn("max-w-[min(24rem,calc(100%-2rem))]", className)}
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onAction();
          }}
        >
          <DialogHeader>
            <DialogTitle className="type-card-title">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {cancel ?? t("account.cancel")}
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={busy}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
