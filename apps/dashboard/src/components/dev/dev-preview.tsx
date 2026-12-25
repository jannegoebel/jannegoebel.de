import { useState } from "react";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { PreviewDocument } from "@/components/preview/preview-document.tsx";
import { config } from "@/config.ts";
import { resolvePageContent, type StoredPage } from "@jg/blocks/page";
import { PageView } from "@jg/blocks/render";
import type { Language } from "@jg/content/plain";

// A developer's page: plain English, no translations.

const both = (de: string, en = de) => ({ de, en });
const SAMPLE: StoredPage = {
  meta: {
    title: both("Personal v2"),
    slug: both("personal-v2"),
    teaser: both("Die zweite Version.", "The second version."),
    seoTitle: both(""),
    seoDescription: both(""),
    cover: null,
    ogImage: null,
    publishedAt: null,
  },
  blocks: [
    {
      id: "intro",
      type: "markdown",
      source: both(
        "Ein **Fastify**-Backend, ein *privates* Dashboard und eine [öffentliche Seite](/).\n\n- Headless-API\n- `TanStack`",
        "A **Fastify** backend, a *private* dashboard and a [public site](/).\n\n- Headless API\n- `TanStack`",
      ),
    },
    { id: "stack", type: "heading", text: both("Stack"), level: 2 },
    {
      id: "columns",
      type: "columns",
      columns: [
        [{ id: "left", type: "markdown", source: both("Links", "Left") }],
        [{ id: "right", type: "markdown", source: both("Rechts", "Right") }],
      ],
    },
  ],
  properties: {},
};

/** A sample page in the website's look, without API or sign-in; the editor has the real preview. */
export function DevPreview() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<Language>("de");
  const page = resolvePageContent(SAMPLE, {
    kind: "subpage",
    language,
    images: {},
    siteUrl: config.websiteUrl,
    properties: [],
    listSettings: null,
  });
  return (
    <>
      <div className="flex gap-2">
        <Button onClick={() => setOpen(true)}>Open the preview</Button>
        <Button variant="outline" onClick={() => setLanguage(language === "de" ? "en" : "de")}>
          Switch language
        </Button>
      </div>
      {open && (
        <PreviewDocument title="Preview" language={language} className="h-96 w-full border">
          <PageView
            kind="subpage"
            page={{ ...page, date: "2026-12-19" }}
            language={language}
            siteUrl={config.websiteUrl}
            blockIds
          />
        </PreviewDocument>
      )}
    </>
  );
}
