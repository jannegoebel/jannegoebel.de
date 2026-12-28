import { cardImageOf, PROPERTY_TYPES, type PropertyType } from "@jg/content/plain";
import { useMutation } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { RadioGroup, RadioGroupItem } from "@/components/_shadcn/ui/radio-group.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { SortableList } from "@/components/content/sortable-list.tsx";
import { moved } from "@/lib/content/moved.ts";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { setCollectionPropertiesMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";
import { useCollectionSaved } from "@/lib/content/collection-cache.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { NEW_PROPERTY, TYPE_ICONS } from "./properties.ts";
import { PropertyEditor } from "./property-editor.tsx";

function newProperty(type: PropertyType): PropertyDefinition {
  const base = { id: NEW_PROPERTY, name: { de: "", en: "" } };
  if (type === "select") return { ...base, type, translatable: false, options: [] };
  if (type === "text") return { ...base, type, translatable: false };
  return { ...base, type };
}

/**
 * The properties of a multiton: a list in their order, which is the order of forms and cards, and
 * the editor of the one chosen below it. Each property is saved on its own; moving one saves the
 * order at once.
 */
export function CollectionProperties({ collection }: { collection: Collection }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const saved = useCollectionSaved();
  const [pending, setPending] = useState<PropertyDefinition | null>(null);
  const [selected, setSelected] = useState<string | null>(collection.properties[0]?.id ?? null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<PropertyDefinition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  // What to do once unsaved changes of the open property may go.
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const leave = (next: () => void) => (dirty ? setLeaving(() => next) : next());
  const save = useMutation(setCollectionPropertiesMutation());
  const properties = collection.properties;
  const editing =
    selected === NEW_PROPERTY ? pending : properties.find(({ id }) => id === selected);

  const put = async (next: PropertyDefinition[]) => {
    setError(null);
    const { data } = await save.mutateAsync({
      path: { id: collection.id },
      body: { properties: next },
    });
    saved(data);
    return data;
  };
  const reorder = async (from: number, to: number) => {
    try {
      await put(moved(properties, from, to));
    } catch (failure) {
      setError(translateError(errorCode(failure)));
    }
  };
  const remove = async (property: PropertyDefinition) => {
    try {
      const data = await put(properties.filter(({ id }) => id !== property.id));
      setDeleting(null);
      setSelected(data.properties[0]?.id ?? null);
      toast.success(t("properties.deleted", { name: localized(property.name) }));
    } catch (failure) {
      setDeleting(null);
      setError(translateError(errorCode(failure)));
    }
  };

  const usage = (property: PropertyDefinition) => {
    const settings = collection.listSettings;
    return [
      t(`properties.types.${property.type}`),
      ...(property.type === "select"
        ? [t("properties.optionCount", { count: property.options.length })]
        : []),
      ...("translatable" in property && property.translatable
        ? [t("properties.translatable")]
        : []),
      ...(settings?.cardProperties.includes(property.id) ? [t("properties.usage.cards")] : []),
      ...(settings?.filter === property.id ? [t("properties.usage.filter")] : []),
      ...(cardImageOf(settings, collection.properties) === property.id
        ? [t("properties.usage.cardImage")]
        : []),
      ...(settings?.sort.by === "property" && settings.sort.property === property.id
        ? [t("properties.usage.sort")]
        : []),
    ].join(" · ");
  };

  const row = (property: PropertyDefinition, grip: ReactNode) => {
    const Icon = TYPE_ICONS[property.type];
    const name = localized(property.name) || t("properties.unnamed");
    const active = selected === property.id;
    return (
      <div
        className={cn(
          "grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-2 border-t bg-card py-1.5 pr-2 pl-1",
          active && "bg-muted",
        )}
      >
        {grip}
        <span aria-hidden className="grid size-7 place-items-center bg-muted [&_svg]:size-4">
          <Icon />
        </span>
        <button
          type="button"
          aria-pressed={active}
          className="min-w-0 py-1 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring/50"
          onClick={() => property.id !== selected && leave(() => setSelected(property.id))}
        >
          <span className="block truncate type-ui">{name}</span>
          <span className="block truncate text-muted-foreground">
            {property.id === NEW_PROPERTY ? t("properties.unsaved") : usage(property)}
          </span>
        </button>
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-control-touch md:size-6"
          aria-label={t("properties.deleteLabel", { name })}
          onClick={() =>
            property.id === NEW_PROPERTY
              ? (setPending(null), setSelected(properties[0]?.id ?? null))
              : setDeleting(property)
          }
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
    );
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("collections.tabs.properties")}</CardTitle>
          <CardDescription>{t("properties.text")}</CardDescription>
          <CardAction>
            <Button
              variant="outline"
              className="h-control-touch md:h-control-sm"
              disabled={pending !== null}
              onClick={() => leave(() => setAdding(true))}
            >
              <Plus aria-hidden />
              {t("properties.add")}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {properties.length === 0 && !pending ? (
            <p className="text-muted-foreground">{t("properties.empty")}</p>
          ) : (
            <div className="border [&_li:first-child>div]:border-t-0">
              <SortableList
                items={properties.map((property) => ({
                  id: property.id,
                  name: localized(property.name),
                  property,
                }))}
                onMove={(from, to) => void reorder(from, to)}
                disabled={save.isPending}
              >
                {({ property }, grip) => row(property, grip)}
              </SortableList>
              {pending && (
                <div className={cn(properties.length === 0 && "[&>div]:border-t-0")}>
                  {row(pending, <span className="w-control-touch md:w-control-sm" />)}
                </div>
              )}
            </div>
          )}
          <FormError message={error} />
        </CardContent>
      </Card>
      {editing && (
        <PropertyEditor
          key={editing.id}
          collection={collection}
          property={editing}
          onDirty={setDirty}
          onSaved={(id) => {
            setPending(null);
            setSelected(id);
          }}
          onDelete={() =>
            editing.id === NEW_PROPERTY
              ? (setPending(null), setSelected(properties[0]?.id ?? null))
              : setDeleting(editing)
          }
        />
      )}
      <AddPropertyDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(type) => {
          setAdding(false);
          setPending(newProperty(type));
          setSelected(NEW_PROPERTY);
        }}
      />
      <ActionDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("properties.deleteQuestion", { name: deleting ? localized(deleting.name) : "" })}
        description={t("properties.deleteText")}
        action={t("properties.delete")}
        destructive
        busy={save.isPending}
        onAction={() => deleting && void remove(deleting)}
      />
      <ActionDialog
        open={leaving !== null}
        onOpenChange={(open) => !open && setLeaving(null)}
        title={t("properties.discardQuestion", {
          name: (editing && localized(editing.name)) || t("properties.newTitle"),
        })}
        description={t("properties.discardText")}
        action={t("properties.discard")}
        destructive
        onAction={() => {
          if (editing?.id === NEW_PROPERTY) setPending(null);
          setDirty(false);
          leaving?.();
          setLeaving(null);
        }}
      />
    </>
  );
}

/** "Property" asks for the type first; it never changes afterwards. */
function AddPropertyDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (type: PropertyType) => void;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<PropertyType>("text");
  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t("properties.addTitle")}
      description={t("properties.addText")}
      action={t("properties.addAction")}
      onAction={() => onAdd(type)}
    >
      <RadioGroup
        value={type}
        onValueChange={(next) => setType(next as PropertyType)}
        aria-label={t("properties.type")}
        className="grid gap-1"
      >
        {PROPERTY_TYPES.map((each) => {
          const Icon = TYPE_ICONS[each];
          return (
            <label
              key={each}
              className="flex min-h-control-touch cursor-pointer items-center gap-2 px-1 md:min-h-control [&_svg]:size-4"
            >
              <RadioGroupItem value={each} />
              <Icon aria-hidden className="text-muted-foreground" />
              {t(`properties.types.${each}`)}
            </label>
          );
        })}
      </RadioGroup>
    </ActionDialog>
  );
}
