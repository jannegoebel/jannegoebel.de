import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { ApiKeysCard } from "@/components/api-keys/api-keys-card.tsx";
import { CreateApiKeyDialog } from "@/components/api-keys/create-api-key-dialog.tsx";
import { Page } from "@/components/page.tsx";

export const Route = createFileRoute("/_app/api-keys")({ component: ApiKeysPage });

/** The keys of the services that read the public API, such as the website. */
function ApiKeysPage() {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const create = () => setCreating(true);
  return (
    <Page
      title={t("apiKeys.title")}
      actions={
        <Button className="h-control-touch md:h-control" onClick={create}>
          <Plus aria-hidden />
          {t("apiKeys.create")}
        </Button>
      }
    >
      <ApiKeysCard onCreate={create} />
      <CreateApiKeyDialog open={creating} onClose={() => setCreating(false)} />
    </Page>
  );
}
