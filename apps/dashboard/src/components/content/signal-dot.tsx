import type { SignalColor } from "@jg/content/plain";
import { cn } from "@/lib/_shadcn/utils.ts";

const COLORS: Record<SignalColor, string> = {
  red: "bg-signal-red",
  "red-soft": "bg-signal-red-soft",
  green: "bg-signal-green",
  "green-soft": "bg-signal-green-soft",
  neutral: "bg-signal-neutral",
  muted: "bg-signal-muted",
};

/** The dot of a select option, in the colour the website shows. */
export function SignalDot({ color, className }: { color: SignalColor; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", COLORS[color], className)}
    />
  );
}
