import { Copy, EllipsisVertical, PencilLine, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";

/** What a template offers, in its row and in the bar of its editor. */
export function TemplateMenu({
  label,
  variant,
  onRename,
  onDuplicate,
  onDelete,
}: {
  label: string;
  variant: "ghost" | "outline";
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={variant}
            size="icon-sm"
            className="size-control-touch md:size-control-sm"
            aria-label={label}
          />
        }
      >
        <EllipsisVertical aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onRename}>
          <PencilLine aria-hidden />
          {t("templates.rename")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDuplicate}>
          <Copy aria-hidden />
          {t("templates.duplicate")}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 aria-hidden />
          {t("templates.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
