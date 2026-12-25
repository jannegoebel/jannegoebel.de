import { TABLE_LIMITS, type TableBlock } from "@jg/blocks/schema";
import { LANGUAGES, type Language } from "@jg/content/plain";
import { Plus, X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { FieldDescription, FieldError } from "@/components/_shadcn/ui/field.tsx";
import { FIELD_HEAD } from "@/components/auth/auth-page.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LanguageTabs } from "@/components/content/localized-field.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useBlockContext } from "./block-context.ts";
import type { FormProps } from "./form-props.ts";

const ACTION = "h-control-touch md:h-control-sm";
const EMPTY = { de: "", en: "" };

/**
 * A grid of inputs in the language shown (design system: BlockForms, Tabelle); the first row is
 * the head. Tab and the arrow keys move through the cells; left and right leave a cell at its
 * edge. "Zeile" and "Spalte" add at the end; the cross after a row and under a column removes
 * it, and the toast brings it back.
 */
export function TableForm({ block, path, onChange }: FormProps<TableBlock>) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();
  const { shown } = useBlockContext();
  const rows = block.rows;
  const width = rows[0]?.length ?? 0;
  const cellId = (row: number, column: number) => fieldId(`${path}.rows.${row}.${column}`);
  const labelId = `${fieldId(path)}-cells-label`;

  // Cells with only one language: the tabs carry the dot, the cells a line below.
  const missing = shown.filter((field) => field.path.startsWith(`${path}.rows.`));
  const missingIn = (each: Language) => missing.filter((field) => field.language === each).length;
  const marked = LANGUAGES.filter((each) => missingIn(each) > 0);
  const isMissing = (row: number, column: number) =>
    missing.some(
      (field) => field.path === `${path}.rows.${row}.${column}` && field.language === language,
    );

  const setCell = (row: number, column: number, text: string) =>
    onChange((table) => ({
      ...table,
      rows: table.rows.map((cells, r) =>
        r === row
          ? cells.map((cell, c) => (c === column ? { ...cell, [language]: text } : cell))
          : cells,
      ),
    }));

  // Removing takes the texts with it; the toast brings them back.
  const shrink = (rest: (table: TableBlock) => TableBlock["rows"], message: string) => {
    const before = block.rows;
    onChange((table) => ({ ...table, rows: rest(table) }));
    toast(message, {
      action: {
        label: t("imageField.undo"),
        onClick: () => onChange((table) => ({ ...table, rows: before })),
      },
    });
  };

  const focusCell = (row: number, column: number) => {
    const element = document.getElementById(cellId(row, column)) as HTMLInputElement | null;
    if (!element) return false;
    element.focus();
    return true;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, row: number, column: number) => {
    const input = event.currentTarget;
    const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
    const atEnd = input.selectionStart === input.value.length;
    // The first cell that exists of the candidates, in order.
    const targets: [number, number][] =
      event.key === "ArrowUp"
        ? [[row - 1, column]]
        : event.key === "ArrowDown"
          ? [[row + 1, column]]
          : event.key === "ArrowLeft" && atStart
            ? [
                [row, column - 1],
                [row - 1, width - 1],
              ]
            : event.key === "ArrowRight" && atEnd
              ? [
                  [row, column + 1],
                  [row + 1, 0],
                ]
              : [];
    if (targets.some(([r, c]) => focusCell(r, c))) event.preventDefault();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className={FIELD_HEAD}>
        <span id={labelId} className="font-medium">
          {t("blocks.fields.cells")}
        </span>
        <LanguageTabs label={t("blocks.fields.cells")} marked={marked} />
      </div>
      <div data-scroll-x className="relative overflow-x-auto pt-px pl-px">
        <table aria-labelledby={labelId} className="border-collapse">
          <tbody>
            {rows.map((cells, row) => (
              <tr key={row}>
                {cells.map((cell, column) => (
                  <td key={column} className="p-0">
                    <input
                      id={cellId(row, column)}
                      lang={language}
                      value={cell[language]}
                      maxLength={TABLE_LIMITS.cell}
                      aria-label={
                        row === 0
                          ? t("blocks.table.headCell", { column: column + 1 })
                          : t("blocks.table.cell", { row, column: column + 1 })
                      }
                      aria-invalid={isMissing(row, column) || undefined}
                      onChange={(event) => setCell(row, column, event.target.value)}
                      onKeyDown={(event) => onKeyDown(event, row, column)}
                      className={cn(
                        "-mt-px -ml-px h-control-touch w-36 min-w-0 border border-input bg-transparent px-2 type-input-mobile outline-none md:h-control md:type-ui",
                        "focus-visible:relative focus-visible:z-10 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 dark:bg-input/30",
                        "aria-invalid:relative aria-invalid:border-warning",
                        row === 0 && "font-medium",
                      )}
                    />
                  </td>
                ))}
                <td className="p-0 pl-1">
                  <RemoveButton
                    label={
                      row === 0
                        ? t("blocks.table.removeHead")
                        : t("blocks.table.removeRow", { row })
                    }
                    disabled={rows.length <= 1}
                    onClick={() =>
                      shrink(
                        (table) => table.rows.filter((_, each) => each !== row),
                        t("blocks.table.rowRemoved"),
                      )
                    }
                  />
                </td>
              </tr>
            ))}
            <tr>
              {Array.from({ length: width }, (_, column) => (
                <td key={column} className="p-0 pt-1 text-center">
                  <RemoveButton
                    label={t("blocks.table.removeColumn", { column: column + 1 })}
                    disabled={width <= 1}
                    onClick={() =>
                      shrink(
                        (table) =>
                          table.rows.map((cells) => cells.filter((_, each) => each !== column)),
                        t("blocks.table.columnRemoved"),
                      )
                    }
                  />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          className={ACTION}
          disabled={rows.length >= TABLE_LIMITS.rows}
          onClick={() =>
            onChange((table) => ({
              ...table,
              rows: [...table.rows, Array.from({ length: Math.max(width, 1) }, () => EMPTY)],
            }))
          }
        >
          <Plus aria-hidden />
          {t("blocks.table.row")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className={ACTION}
          disabled={width >= TABLE_LIMITS.columns}
          onClick={() =>
            onChange((table) => ({
              ...table,
              rows: (table.rows.length > 0 ? table.rows : [[]]).map((cells) => [...cells, EMPTY]),
            }))
          }
        >
          <Plus aria-hidden />
          {t("blocks.table.column")}
        </Button>
      </div>
      {missingIn(language) > 0 ? (
        <FieldError className="text-warning">
          {t(`blocks.table.missing.${language}`, { count: missingIn(language) })}
        </FieldError>
      ) : (
        missing.length > 0 && (
          <FieldError className="text-warning">
            {t(`blocks.table.missing.${language === "de" ? "en" : "de"}`, {
              count: missing.length,
            })}
          </FieldError>
        )
      )}
      <FieldDescription>{t("blocks.table.text")}</FieldDescription>
    </div>
  );
}

/** The cross after a row or under a column. */
function RemoveButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="size-control-touch text-muted-foreground md:size-control"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <X aria-hidden />
    </Button>
  );
}
