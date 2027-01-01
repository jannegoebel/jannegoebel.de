import { cardImageOf, MAX_CARD_PROPERTIES } from "@jg/content/plain";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Checkbox } from "@/components/_shadcn/ui/checkbox.tsx";
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/_shadcn/ui/field.tsx";
import { RadioGroup, RadioGroupItem } from "@/components/_shadcn/ui/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { FIELD_HEAD, SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { setCollectionListSettingsMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection, ListSettings, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";
import { useCollectionSaved } from "@/lib/content/collection-cache.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** "None" in a select; property ids are slugs, which never have an underscore. */
const NONE = "_none";

/** How the overview lists its subpages: sort, card image, filter and the values on the cards. */
export function CollectionListSettings({ collection }: { collection: Collection }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const saved = useCollectionSaved();
  // A multiton always has them.
  const [settings, setSettings] = useState<ListSettings>(collection.listSettings!);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation(setCollectionListSettingsMutation());
  const properties = collection.properties;
  const ofType = (...types: PropertyDefinition["type"][]) =>
    properties.filter((property) => types.includes(property.type));
  const sortable = ofType("select", "date", "number");
  const images = ofType("image");
  const selects = ofType("select");
  const onCards = properties.filter((property) => property.type !== "image");
  const name = (property: PropertyDefinition) => localized(property.name);

  const sortValue =
    settings.sort.by === "property" ? `property:${settings.sort.property}` : settings.sort.by;
  const direction = settings.sort.by === "manual" ? "desc" : settings.sort.direction;
  const setSort = (value: string) => {
    if (value === "manual") setSettings({ ...settings, sort: { by: "manual" } });
    else if (value === "date") setSettings({ ...settings, sort: { by: "date", direction } });
    else {
      const property = value.slice("property:".length);
      setSettings({ ...settings, sort: { by: "property", property, direction } });
    }
  };

  const submit = async () => {
    setError(null);
    try {
      const { data } = await save.mutateAsync({
        path: { id: collection.id },
        body: { listSettings: settings },
      });
      saved(data);
      toast.success(t("collections.saved"));
    } catch (failure) {
      setError(translateError(errorCode(failure)));
    }
  };

  const sortItems = {
    manual: t("listSettings.sortManual"),
    date: t("listSettings.sortDate"),
    ...Object.fromEntries(
      sortable.map((property) => [
        `property:${property.id}`,
        t("listSettings.sortProperty", { name: name(property) }),
      ]),
    ),
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("collections.tabs.list")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <Field>
          <div className={FIELD_HEAD}>
            <FieldLabel htmlFor="list-sort" className="font-medium">
              {t("listSettings.sort")}
            </FieldLabel>
          </div>
          <Select
            value={sortValue}
            onValueChange={(next) => next && setSort(next)}
            items={sortItems}
          >
            <SelectTrigger id="list-sort" className={`w-full ${SELECT_CONTROL}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(sortItems).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>{t("listSettings.sortText")}</FieldDescription>
        </Field>
        {settings.sort.by !== "manual" ? (
          <FieldSet>
            <FieldLegend variant="label" className="flex min-h-8 items-center font-medium">
              {t("listSettings.direction")}
            </FieldLegend>
            <RadioGroup
              value={direction}
              onValueChange={(next) =>
                settings.sort.by !== "manual" &&
                setSettings({
                  ...settings,
                  sort: { ...settings.sort, direction: next as "asc" | "desc" },
                })
              }
              className="flex flex-wrap gap-4"
            >
              {(["asc", "desc"] as const).map((each) => (
                <label
                  key={each}
                  className="flex min-h-control-touch items-center gap-2 md:min-h-0"
                >
                  <RadioGroupItem value={each} />
                  {t(`listSettings.${each}`)}
                </label>
              ))}
            </RadioGroup>
            <FieldDescription>{t("listSettings.directionText")}</FieldDescription>
          </FieldSet>
        ) : (
          <div />
        )}
        <PropertySelect
          id="list-card-image"
          label={t("listSettings.cardImage")}
          value={cardImageOf(settings, properties)}
          required
          options={images}
          onChange={(cardImage) => setSettings({ ...settings, cardImage })}
          description={
            images.length > 0 ? t("listSettings.cardImageText") : t("listSettings.noImageProperty")
          }
        />
        <PropertySelect
          id="list-filter"
          label={t("listSettings.filter")}
          value={settings.filter}
          options={selects}
          onChange={(filter) => setSettings({ ...settings, filter })}
          description={
            selects.length > 0 ? t("listSettings.filterText") : t("listSettings.noSelectProperty")
          }
        />
        <FieldSet className="md:col-span-2">
          <FieldLegend variant="label" className="flex min-h-8 items-center font-medium">
            {t("listSettings.onCards")}
          </FieldLegend>
          {onCards.length > 0 ? (
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {onCards.map((property) => {
                const checked = settings.cardProperties.includes(property.id);
                const full = settings.cardProperties.length >= MAX_CARD_PROPERTIES;
                return (
                  <label
                    key={property.id}
                    className="flex min-h-control-touch items-center gap-2 md:min-h-0"
                  >
                    <Checkbox
                      checked={checked}
                      disabled={!checked && full}
                      onCheckedChange={(next) =>
                        setSettings({
                          ...settings,
                          // In the order of the properties, as the cards show them.
                          cardProperties: onCards
                            .map(({ id }) => id)
                            .filter((id) =>
                              id === property.id ? next : settings.cardProperties.includes(id),
                            ),
                        })
                      }
                    />
                    {name(property)}
                  </label>
                );
              })}
            </div>
          ) : null}
          <FieldDescription>
            {onCards.length > 0 ? t("listSettings.onCardsText") : t("listSettings.noProperties")}
          </FieldDescription>
        </FieldSet>
        <div className="md:col-span-2">
          <FormError message={error} />
        </div>
      </CardContent>
      <CardFooter className="justify-end">
        <Button
          className="h-control-touch md:h-control"
          disabled={save.isPending}
          onClick={() => void submit()}
        >
          {t("collections.save")}
        </Button>
      </CardFooter>
    </Card>
  );
}

/** One property of fitting type, or none unless `required`; disabled with none to choose. */
function PropertySelect({
  id,
  label,
  value,
  options,
  required = false,
  onChange,
  description,
}: {
  id: string;
  label: string;
  value: string | null;
  options: PropertyDefinition[];
  required?: boolean;
  onChange: (next: string | null) => void;
  description: string;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const items = {
    ...((!required || options.length === 0) && { [NONE]: t("listSettings.none") }),
    ...Object.fromEntries(options.map((property) => [property.id, localized(property.name)])),
  };
  return (
    <Field data-disabled={options.length === 0 || undefined}>
      <div className={FIELD_HEAD}>
        <FieldLabel htmlFor={id} className="font-medium">
          {label}
        </FieldLabel>
      </div>
      <Select
        value={value ?? NONE}
        onValueChange={(next) => onChange(!next || next === NONE ? null : next)}
        items={items}
        disabled={options.length === 0}
      >
        <SelectTrigger id={id} className={`w-full ${SELECT_CONTROL}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(items).map(([key, text]) => (
            <SelectItem key={key} value={key}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldDescription>{description}</FieldDescription>
    </Field>
  );
}
