import { Toaster as Sonner } from "sonner";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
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
            "type-body flex w-[min(24rem,calc(100vw-2rem))] items-start gap-2 bg-popover p-3 text-popover-foreground shadow-menu ring-1 ring-card-ring [&_svg]:size-4 [&_svg]:shrink-0",
          title: "type-ui",
          description: "text-muted-foreground",
          // Centred on the first line of the title, which is as high as the icon. `before` makes
          // it as high for a finger as every other control.
          actionButton: cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "relative -my-1.5 -mr-1.5 ml-auto before:absolute before:-inset-1.75",
          ),
          success: "[&_[data-icon]]:text-success",
          error: "[&_[data-icon]]:text-destructive",
        },
      }}
    />
  );
}
