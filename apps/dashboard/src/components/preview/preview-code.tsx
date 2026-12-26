import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { onDemand } from "@/lib/on-demand.ts";
import type * as Previews from "./page-preview.tsx";

/** Brings the website's renderers and Markdown with it, so narrow windows load it with its tab. */
const usePreviewCode = onDemand(() => import("./page-preview.tsx"));

/** The previews once their code is there; without it this pane says so, and the editor goes on. */
export function PreviewCode({ children }: { children: (code: typeof Previews) => ReactNode }) {
  const { t } = useTranslation();
  const { code, failed, retry } = usePreviewCode();
  if (code) return children(code);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-muted p-4 text-center">
      {failed && (
        <>
          <p role="status">{t("onDemand.preview")}</p>
          <Button
            variant="outline"
            size="sm"
            className="h-control-touch md:h-control-sm"
            onClick={retry}
          >
            <RefreshCw aria-hidden />
            {t("onDemand.retry")}
          </Button>
        </>
      )}
    </div>
  );
}
