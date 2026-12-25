import { LocalIdSchema, localizedText, required } from "@jg/content";
import { z } from "zod";
import { isExternal, LinkUrlSchema, type ResolveContext } from "../common.ts";

export const LINK_BUTTON_STYLES = ["plain", "accent"] as const;

/** A link as a button; `accent` at most once per page, for what the page is about. */
export const LinkButtonBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("link-button"),
  label: localizedText(60, { required: true }),
  url: required(LinkUrlSchema),
  style: z.enum(LINK_BUTTON_STYLES),
});
export type LinkButtonBlock = z.infer<typeof LinkButtonBlockSchema>;

export const ResolvedLinkButtonBlockSchema = z.object({
  id: z.string(),
  type: z.literal("link-button"),
  label: z.string(),
  url: z.string(),
  style: z.enum(LINK_BUTTON_STYLES),
  /** To another host: opens in a new tab with an arrow. */
  external: z.boolean(),
});
export type ResolvedLinkButtonBlock = z.infer<typeof ResolvedLinkButtonBlockSchema>;

export function resolveLinkButton(
  block: LinkButtonBlock,
  context: ResolveContext,
): ResolvedLinkButtonBlock | null {
  const label = block.label[context.language];
  if (!label || !block.url) return null;
  return {
    id: block.id,
    type: "link-button",
    label,
    url: block.url,
    style: block.style,
    external: isExternal(block.url, context.siteUrl),
  };
}
