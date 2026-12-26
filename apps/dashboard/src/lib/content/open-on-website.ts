import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { config } from "@/config.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { createPreviewTokenMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/**
 * "View on website": what visitors see opens directly; a draft, a change or a hidden collection
 * opens in the website's draft mode with a fresh preview link. The tab opens at once, so the
 * browser does not take it for a popup, and gets its address when the link is there.
 */
export function useOpenOnWebsite() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const preview = useMutation(createPreviewTokenMutation());
  return async (
    path: string,
    /** `prepare` runs first, e.g. saving; its path counts, and without one nothing opens. */
    { live, prepare }: { live: boolean; prepare?: () => Promise<string | null> },
  ) => {
    if (live) {
      window.open(`${config.websiteUrl}${path}`, "_blank", "noopener");
      return;
    }
    const tab = window.open("about:blank", "_blank");
    const target = prepare ? await prepare() : path;
    if (target === null) {
      tab?.close();
      return;
    }
    preview.mutate(
      { body: { path: target } },
      {
        onSuccess: ({ data }) => {
          if (tab) {
            tab.opener = null;
            tab.location.href = data.url;
          } else {
            toast(t("pages.previewReady"), {
              action: {
                label: t("pages.openPreview"),
                onClick: () => window.open(data.url, "_blank", "noopener"),
              },
            });
          }
        },
        onError: (failure) => {
          tab?.close();
          toast.error(translateError(errorCode(failure)));
        },
      },
    );
  };
}
