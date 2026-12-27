import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";

/**
 * A page before signing in: no shell, one column of at most 60ch in the middle, with exactly one
 * main action (design system: "Anmeldung, Konto und Mails").
 */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-cols-[minmax(0,1fr)] place-items-center p-4">
      <div className="flex w-[min(60ch,100%)] flex-col gap-4">{children}</div>
    </main>
  );
}

const MARK_TONES = { neutral: "text-foreground", success: "text-success", warning: "text-warning" };

/** Title and text; pages that only tell something start with an icon in a square. */
export function AuthHead({
  title,
  text,
  step,
  icon: Icon,
  tone = "neutral",
}: {
  title: string;
  text?: string;
  step?: string;
  icon?: LucideIcon;
  tone?: keyof typeof MARK_TONES;
}) {
  return (
    <div className="flex flex-col gap-2">
      {Icon && (
        <span className={cn("grid size-10 place-items-center bg-muted", MARK_TONES[tone])}>
          <Icon aria-hidden className="size-5" />
        </span>
      )}
      {step && <p className="text-muted-foreground">{step}</p>}
      <h1 className="type-page-title">{title}</h1>
      {text && <p className="wrap-anywhere text-muted-foreground">{text}</p>}
    </div>
  );
}

/** The way back, as a link below the main action. */
export function BackToSignIn() {
  const { t } = useTranslation();
  return (
    <Link to="/sign-in" className={cn(buttonVariants({ variant: "link" }), "self-center")}>
      {t("auth.backToSignIn")}
    </Link>
  );
}

/**
 * Height and text of controls: touch size below md, so iOS does not zoom into a field. It needs the
 * `max-md:`, or the `text-xs` of the shadcn input wins. What is longer than the field ends with an
 * ellipsis until it has the focus.
 */
export const CONTROL =
  "h-control-touch max-md:type-input-mobile text-ellipsis md:h-control md:type-ui md:font-normal";
/**
 * The same for a select trigger, whose own height (`data-[size=default]:h-8`) would otherwise win
 * and leave it shorter than the inputs beside it on the phone.
 */
export const SELECT_CONTROL = `${CONTROL} data-[size=default]:h-control-touch md:data-[size=default]:h-control`;
/** The row of a field's label, as tall as the language tabs, so fields side by side line up. */
export const FIELD_HEAD = "flex min-h-8 items-center justify-between gap-2";
/** The one main action of a page, full width. */
export const MAIN_ACTION = "h-control-lg w-full";
