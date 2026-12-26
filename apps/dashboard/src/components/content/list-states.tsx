import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";

/** A list while it loads: rows with the place of an icon and two lines. */
export function SkeletonRows() {
  return (
    <div aria-hidden className="border">
      {["w-1/2", "w-2/5", "w-3/5"].map((width) => (
        <div key={width} className="flex items-center gap-3 border-t p-3 first:border-t-0">
          <Skeleton className="size-8" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3.5", width)} />
            <Skeleton className="h-3.5 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Something did not load: what, why nothing is lost, and another try for it alone. */
export function LoadError({
  title,
  text,
  onRetry,
}: {
  title: string;
  text: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        <p>{text}</p>
        <Button
          variant="outline"
          size="sm"
          className="h-control-touch md:h-control-sm"
          onClick={onRetry}
        >
          {t("modules.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
