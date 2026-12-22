import { Toaster as Sonner } from "sonner";
import { useTheme } from "@/lib/theme/use-theme.ts";

/** Toasts at the bottom right (design system: Toast), in the theme of the page. */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme}
      position="bottom-right"
      duration={4_000}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-[min(24rem,calc(100vw-2rem))] items-start gap-2 bg-popover p-3 text-popover-foreground shadow-menu ring-1 ring-card-ring [&_svg]:size-4 [&_svg]:shrink-0",
          title: "type-ui",
          description: "text-muted-foreground",
          success: "[&_[data-icon]]:text-success",
          error: "[&_[data-icon]]:text-destructive",
        },
      }}
    />
  );
}
