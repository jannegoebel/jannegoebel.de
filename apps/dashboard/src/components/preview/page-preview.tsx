import { type PageContext, pageUploads, resolvePageContent, subpageDay } from "@jg/blocks/page";
import { PageView } from "@jg/blocks/render";
import type { Block } from "@jg/blocks/schema";
import type { Language } from "@jg/content/plain";
import { ExternalLink, Laptop, Monitor, Smartphone, Tablet } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LanguageTabs } from "@/components/content/localized-field.tsx";
import { config } from "@/config.ts";
import type { Collection, PageContent } from "@/lib/api/internal/types.gen.ts";
import { useUploadedImages } from "@/lib/uploads/use-uploads.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PreviewBoundary } from "./preview-boundary.tsx";
import { PreviewContent } from "./preview-content.tsx";
import {
  PREVIEW_DEVICES,
  type PreviewDevice,
  readPreviewDevice,
  storePreviewDevice,
} from "./preview-devices.ts";
import { PreviewFrame } from "./preview-frame.tsx";

const ICONS: Record<PreviewDevice, ReactNode> = {
  iphone: <Smartphone aria-hidden />,
  ipad: <Tablet aria-hidden />,
  macbook: <Laptop aria-hidden />,
  "4k": <Monitor aria-hidden />,
};
const DEVICES = Object.keys(PREVIEW_DEVICES) as PreviewDevice[];

/**
 * A page as the website will show it, from the draft in memory (design system: PreviewFrame): the
 * website's renderers and stylesheet in a frame as large as the chosen device, in the language of
 * the fields. A click on a block chooses it, the chosen one is outlined.
 */
export function PagePreview({
  collection,
  content,
  firstPublishedAt,
  marked,
  selected,
  onSelect,
  onView,
  strip,
}: {
  collection: Collection;
  /** Null while it loads: the device stays empty. */
  content: PageContent | null;
  /** The day a subpage without a date of its own carries. */
  firstPublishedAt: string | null;
  /** Languages in which something is missing. */
  marked: Language[];
  /** The block whose form is open, by id. */
  selected: string | null;
  onSelect: (id: string) => void;
  /** Opens the real page, where it can show this. */
  onView?: () => void;
  /** Between the tools and the device, e.g. which version this is. */
  strip?: ReactNode;
}) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();
  const wide = useWide();
  const [chosen, setChosen] = useState(readPreviewDevice);
  const device = chosen ?? (wide ? "macbook" : "iphone");
  const { width, height } = PREVIEW_DEVICES[device];
  const page = content && { ...content, blocks: content.blocks as Block[] };
  const { images, loading } = useUploadedImages(
    page ? pageUploads(page, collection.properties) : [],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 bg-muted px-4 pt-3 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Tabs
            value={device}
            onValueChange={(next: PreviewDevice) => {
              setChosen(next);
              storePreviewDevice(next);
            }}
          >
            <TabsList aria-label={t("pages.preview.device")}>
              {DEVICES.map((each) => {
                const { name } = PREVIEW_DEVICES[each];
                return (
                  <TabsTrigger
                    key={each}
                    value={each}
                    aria-label={name}
                    title={name}
                    className="px-1.5"
                  >
                    {ICONS[each]}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
          <LanguageTabs label={t("pages.preview.title")} marked={marked} />
          <span className="text-muted-foreground">
            {width} × {height}
          </span>
        </div>
        {onView && (
          <Button
            variant="outline"
            size="sm"
            className="h-control-touch w-control-touch px-0 md:h-control-sm md:w-auto md:px-2.5"
            onClick={onView}
          >
            <span className="sr-only md:not-sr-only">{t("pages.viewOnWebsite")}</span>
            <ExternalLink aria-hidden />
          </Button>
        )}
      </div>
      {strip}
      <PreviewFrame device={device}>
        {(scale) =>
          // Not without its images: they would push the text down a moment later.
          page &&
          !loading && (
            <PreviewContent
              selected={selected}
              view={`${device} ${language}`}
              scale={scale}
              onSelect={onSelect}
            >
              <PreviewBoundary
                content={content}
                fallback={<p className="normal-case">{t("pages.preview.failed")}</p>}
              >
                <Resolved
                  content={page}
                  firstPublishedAt={firstPublishedAt}
                  kind={collection.type === "singleton" ? "singleton" : "subpage"}
                  language={language}
                  images={images}
                  siteUrl={config.websiteUrl}
                  properties={collection.properties}
                  listSettings={collection.listSettings}
                />
              </PreviewBoundary>
            </PreviewContent>
          )
        }
      </PreviewFrame>
    </div>
  );
}

/** Resolved here instead of by the API, with the same function. */
function Resolved({
  content,
  firstPublishedAt,
  ...context
}: PageContext & {
  content: Parameters<typeof resolvePageContent>[0];
  firstPublishedAt: string | null;
}) {
  const { meta } = content;
  const date =
    "publishedAt" in meta
      ? subpageDay(meta, firstPublishedAt === null ? null : new Date(firstPublishedAt))
      : null;
  return (
    <PageView
      kind={context.kind}
      page={{ ...resolvePageContent(content, context), date }}
      language={context.language}
      siteUrl={context.siteUrl}
      blockIds
    />
  );
}
