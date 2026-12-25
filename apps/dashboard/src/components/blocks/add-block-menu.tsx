import { BLOCK_TYPE_ORDER, BLOCK_TYPES, emptyBlock } from "@jg/blocks/registry";
import type { Block, BlockType } from "@jg/blocks/schema";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useBlockContext } from "./block-context.ts";
import { BLOCK_ICONS, newBlockId } from "./block-types.tsx";

/**
 * "Block" (+): the types as a menu; a new block comes empty, with sensible choices preset. In a
 * column there are no columns; the property block needs a multiton with a property to show.
 */
export function AddBlockMenu({
  inColumn = false,
  label,
  variant = "outline",
  className,
  disabled,
  onAdd,
}: {
  inColumn?: boolean;
  /** The button's name for screen readers, e.g. "Block in Spalte 2". */
  label?: string;
  variant?: "outline" | "ghost";
  className?: string;
  disabled?: boolean;
  onAdd: (block: Block) => void;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { multiton, definitions } = useBlockContext();
  const property = definitions.find((definition) => definition.type !== "image");
  const types = BLOCK_TYPE_ORDER.filter(
    (type) =>
      (!inColumn || BLOCK_TYPES[type].inColumns) && (multiton || !BLOCK_TYPES[type].multitonOnly),
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={variant}
            size="sm"
            className={className}
            disabled={disabled}
            aria-label={label}
          />
        }
      >
        <Plus aria-hidden />
        {t("blocks.add")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        {types.map((type: BlockType) => {
          const Icon = BLOCK_ICONS[type];
          const disabled = type === "property" && !property;
          return (
            <DropdownMenuItem
              key={type}
              disabled={disabled}
              onClick={() => onAdd(emptyBlock(type, newBlockId(), property?.id))}
            >
              <Icon aria-hidden />
              {localized(BLOCK_TYPES[type].label)}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
