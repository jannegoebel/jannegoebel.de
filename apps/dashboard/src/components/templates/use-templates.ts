import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ApiError, errorCode } from "@/lib/api/api-error.ts";
import {
  createTemplateMutation,
  listTemplatesOptions,
  listTemplatesQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Template } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** What the API allows for a template's name. */
export const TEMPLATE_NAME_LIMIT = 60;

/** The templates of a collection: loading them anew after a change, and one as it is now. */
export function useTemplates(collectionId: string) {
  const queryClient = useQueryClient();
  const path = { id: collectionId };
  return {
    refresh: () => queryClient.invalidateQueries({ queryKey: listTemplatesQueryKey({ path }) }),
    /**
     * Renaming and duplicating send the blocks along, so they need those the API has now, not the
     * ones of a list loaded before a change in another tab. Throws if it is gone.
     */
    latest: async (id: string): Promise<Template> => {
      const { data } = await queryClient.fetchQuery({
        ...listTemplatesOptions({ path }),
        staleTime: 0,
        // Without a network it fails, as the change after it would, instead of waiting for one.
        networkMode: "always",
        retry: false,
      });
      const template = data.find((each) => each.id === id);
      if (!template) throw new ApiError("template_not_found", { status: 404 });
      return template;
    },
  };
}

/** Opens a template in its editor. */
export function useOpenTemplate(collectionId: string) {
  const navigate = useNavigate();
  return (templateId: string) =>
    void navigate({
      to: "/collections/$id/templates/$templateId",
      params: { id: collectionId, templateId },
    });
}

/** "Duplicate": asks nothing, the toast leads to the copy. */
export function useDuplicateTemplate(collectionId: string) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { refresh } = useTemplates(collectionId);
  const open = useOpenTemplate(collectionId);
  const create = useMutation(createTemplateMutation());

  return async (source: () => Promise<Pick<Template, "name" | "blocks">>) => {
    try {
      const template = await source();
      // The end of a long name makes room for what tells the two apart.
      const room = TEMPLATE_NAME_LIMIT - t("templates.copyName", { name: "" }).length;
      const name = t("templates.copyName", { name: template.name.slice(0, room).trim() });
      const { data } = await create.mutateAsync({
        path: { id: collectionId },
        body: { name, blocks: template.blocks },
      });
      await refresh();
      toast.success(t("templates.duplicated", { name: data.name }), {
        action: { label: t("templates.open"), onClick: () => open(data.id) },
      });
    } catch (error) {
      toast.error(translateError(errorCode(error)));
    }
  };
}
