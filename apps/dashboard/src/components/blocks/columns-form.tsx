import { BLOCK_TYPES } from "@jg/blocks/registry";
import type { ColumnsBlock, InnerBlock } from "@jg/blocks/schema";
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { FieldDescription } from "@/components/_shadcn/ui/field.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SegmentedControl } from "@/components/form/segmented-control.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { AddBlockMenu } from "./add-block-menu.tsx";
import { useBlockContext, useFieldProblems } from "./block-context.ts";
import type { FormProps } from "./form-props.ts";
import { InnerBlockForm } from "./inner-block-form.tsx";
import { BLOCK_ICONS, blockSummary, ICON_ACTION, moved } from "./block-types.tsx";

/**
 * Two or three columns, each a list of blocks without columns (design system: BlockForms,
 * Spalten). A block of a column opens its form below it; one at a time. Fewer columns move the
 * blocks of the last one into the one before, so nothing is lost.
 */
export function ColumnsForm({ block, path, onChange }: FormProps<ColumnsBlock>) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { language } = useEditLanguage();
  const { reveal, focus, definitions } = useBlockContext();
  const problems = useFieldProblems();
  const [open, setOpen] = useState<string | null>(null);
  const countId = fieldId(`${path}.columns`);

  // "Go to field" inside a column's block opens it.
  useEffect(() => {
    const match = reveal?.path.match(
      new RegExp(String.raw`^${path.replaceAll(".", "\\.")}\.columns\.(\d+)\.(\d+)`),
    );
    const inner = match ? block.columns[Number(match[1])]?.[Number(match[2])] : undefined;
    if (inner) setOpen(inner.id);
    // Only a new request opens; the block changing does not.
  }, [reveal, path]);

  const setCount = (count: "2" | "3") =>
    onChange((current) => {
      const columns = [...current.columns];
      if (count === "3" && columns.length === 2) columns.push([]);
      if (count === "2" && columns.length === 3) columns[1] = [...columns[1]!, ...columns.pop()!];
      return { ...current, columns };
    });

  const setColumn = (column: number, update: (blocks: InnerBlock[]) => InnerBlock[]) =>
    onChange((current) => ({
      ...current,
      columns: current.columns.map((blocks, each) => (each === column ? update(blocks) : blocks)),
    }));

  function remove(column: number, index: number) {
    const removed = block.columns[column]![index]!;
    setColumn(column, (blocks) => blocks.filter((each) => each.id !== removed.id));
    toast(t("blocks.removed", { type: localized(BLOCK_TYPES[removed.type].label) }), {
      action: {
        label: t("imageField.undo"),
        onClick: () =>
          setColumn(column, (blocks) => {
            const next = [...blocks];
            next.splice(Math.min(index, next.length), 0, removed);
            return next;
          }),
      },
    });
  }

  const summary = (inner: InnerBlock): string => {
    if (inner.type === "gallery") return t("blocks.images", { count: inner.items.length });
    if (inner.type === "property") {
      const definition = definitions.find(({ id }) => id === inner.property);
      return definition ? localized(definition.name) : "";
    }
    if (inner.type === "divider") return t(`blocks.kinds.${inner.kind}`);
    return blockSummary(inner, language);
  };

  return (
    <div className="flex flex-col gap-4">
      <PlainField id={countId} label={t("blocks.fields.columns")}>
        <SegmentedControl
          id={countId}
          labelledBy={`${countId}-label`}
          fill={false}
          value={String(block.columns.length) as "2" | "3"}
          options={[
            { value: "2", label: "2" },
            { value: "3", label: "3" },
          ]}
          onChange={setCount}
        />
      </PlainField>
      {block.columns.map((blocks, column) => {
        const columnName = t("blocks.column", { number: column + 1 });
        return (
          <section
            key={column}
            aria-label={columnName}
            className="flex flex-col gap-2 border-l-2 border-border pl-3"
          >
            <div className="flex min-h-8 items-center justify-between gap-2">
              <h3 className="font-medium">{columnName}</h3>
              <AddBlockMenu<InnerBlock>
                inColumn
                variant="ghost"
                label={t("blocks.addTo", { column: columnName })}
                className="h-control-touch md:h-control-sm"
                onAdd={(inner) => {
                  setColumn(column, (current) => [...current, inner]);
                  setOpen(inner.id);
                  focus(`${path}.columns.${column}.${blocks.length}`);
                }}
              />
            </div>
            {blocks.length === 0 ? (
              <p className="text-muted-foreground">{t("blocks.emptyColumn")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {blocks.map((inner, index) => {
                  const innerPath = `${path}.columns.${column}.${index}`;
                  const Icon = BLOCK_ICONS[inner.type];
                  const type = localized(BLOCK_TYPES[inner.type].label);
                  const name = t("blocks.inColumn", {
                    type,
                    number: index + 1,
                    column: columnName,
                  });
                  const expanded = open === inner.id;
                  const text = summary(inner);
                  return (
                    <li
                      key={inner.id}
                      id={fieldId(innerPath)}
                      tabIndex={-1}
                      className="flex flex-col border border-border outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <div className="flex items-center gap-2 p-1 pl-2">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-label={name}
                          onClick={() => setOpen(expanded ? null : inner.id)}
                          className="flex min-h-control-touch min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring/50 md:min-h-control"
                        >
                          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                          <span className="flex min-w-0 flex-col">
                            <span className="flex items-center gap-1.5 font-medium">
                              {type}
                              {problems.marked(innerPath) && (
                                <>
                                  <span aria-hidden className="size-1.5 rounded-full bg-warning" />
                                  <span className="sr-only">{t("localized.missingMark")}</span>
                                </>
                              )}
                            </span>
                            {text && <span className="truncate text-muted-foreground">{text}</span>}
                          </span>
                          <ChevronDown
                            aria-hidden
                            className={cn(
                              "ml-auto size-4 shrink-0 text-muted-foreground transition-transform",
                              expanded && "rotate-180",
                            )}
                          />
                        </button>
                        <div className="flex shrink-0">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className={ICON_ACTION}
                            aria-label={t("blocks.up", { name })}
                            disabled={index === 0}
                            onClick={() =>
                              setColumn(column, (current) => moved(current, index, -1))
                            }
                          >
                            <ArrowUp aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className={ICON_ACTION}
                            aria-label={t("blocks.down", { name })}
                            disabled={index === blocks.length - 1}
                            onClick={() => setColumn(column, (current) => moved(current, index, 1))}
                          >
                            <ArrowDown aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className={ICON_ACTION}
                            aria-label={t("blocks.remove", { name })}
                            onClick={() => remove(column, index)}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                      </div>
                      {expanded && (
                        <div className="border-t border-border p-3">
                          <InnerBlockForm
                            block={inner}
                            path={innerPath}
                            onChange={(update) =>
                              setColumn(column, (current) =>
                                current.map((each) => (each.id === inner.id ? update(each) : each)),
                              )
                            }
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
      <FieldDescription>{t("blocks.columnsText")}</FieldDescription>
    </div>
  );
}
