import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { CONTROL, SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { FieldLock } from "@/components/form/field-lock.tsx";
import { LeaveDialog } from "@/components/form/leave-dialog.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { IconPicker } from "@/components/icons/icon-picker.tsx";
import { useSuggestedIcons } from "@/components/icons/use-suggested-icons.ts";
import { fieldId } from "@/components/pages/editor/fields.ts";
import {
  createContactMethodMutation,
  updateContactMethodMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ContactMethod } from "@/lib/api/internal/types.gen.ts";
import { useFormProblems } from "@/lib/form/use-form-problems.ts";
import { useManualSave, useSaveShortcut } from "@/lib/form/use-manual-save.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import {
  CONTACT_TYPES,
  type ContactForm,
  contactForm,
  contactInput,
  contactProblems,
  suggestedIcon,
} from "@/lib/modules/contact-method.ts";

const ACTION = "h-control-touch md:h-control";
const INPUT_MODES = { link: "url", email: "email", phone: "tel" } as const;

/**
 * A contact method, or a new one, below its row (design system: PageContactMethods). "Save"
 * counts on the website at once and closes the form.
 */
export function ContactMethodForm({
  method,
  onDirty,
  onSaved,
  onClose,
}: {
  method: ContactMethod | null;
  /** Whether something is not saved, so opening another form can ask first. */
  onDirty: (dirty: boolean) => void;
  /** Loads the list again. */
  onSaved: () => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const create = useMutation(createContactMethodMutation());
  const update = useMutation(updateContactMethodMutation());
  const [form, setForm] = useState(() => contactForm(method));
  const suggested = useSuggestedIcons();
  // Until one is chosen the icon follows type and address.
  const icon = form.icon ?? suggestedIcon(form, suggested.data ?? []);
  const problems = useFormProblems({
    text: ({ path, code }) =>
      path === "url" && code !== "required" ? t(`contact.invalid.${form.type}`) : null,
  });
  const { errors } = problems;
  const { dirty, saving, blocker, save: start } = useManualSave(form, send);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  // Cancelled while it saves, another form may be open by the time that is done.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const change = (next: Partial<ContactForm>, ...paths: string[]) => {
    setForm((current) => ({ ...current, ...next }));
    problems.clear(...paths);
  };

  async function send(sent: ContactForm) {
    const body = contactInput(sent, icon!);
    const name = localized(body.label);
    try {
      if (method) await update.mutateAsync({ path: { id: method.id }, body });
      else await create.mutateAsync({ body });
    } catch (error) {
      problems.fail(error);
      return false;
    }
    toast.success(t(method ? "contact.saved" : "contact.created", { name }));
    await onSaved();
    if (mounted.current) onClose();
    return true;
  }

  function save() {
    if (saving) return;
    if (method && !dirty) return onClose();
    const found = contactProblems(form, icon);
    if (found.length > 0) problems.show(found);
    else start();
  }
  useSaveShortcut(save);

  const types = Object.fromEntries(CONTACT_TYPES.map((type) => [type, t(`contact.types.${type}`)]));
  const addressId = fieldId("url");
  const iconId = fieldId("icon");

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="@container flex flex-col gap-4 border-t border-border p-3"
    >
      <FieldLock locked={saving} className="flex flex-col gap-4">
        <div className="grid items-start gap-4 @min-[30rem]:grid-cols-2">
          <PlainField id={fieldId("type")} label={t("contact.type")}>
            <Select
              value={form.type}
              onValueChange={(type) => type && change({ type }, "url")}
              items={types}
            >
              <SelectTrigger id={fieldId("type")} className={`w-full ${SELECT_CONTROL}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTACT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {types[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PlainField>
          <PlainField id={addressId} label={t(`contact.addresses.${form.type}`)} error={errors.url}>
            <Input
              id={addressId}
              value={form.address}
              onChange={(event) => change({ address: event.target.value }, "url")}
              inputMode={INPUT_MODES[form.type]}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={1900}
              aria-invalid={errors.url === undefined ? undefined : true}
              aria-describedby={errors.url === undefined ? undefined : `${addressId}-error`}
              className={CONTROL}
            />
          </PlainField>
        </div>
        <LocalizedField
          id={fieldId("label")}
          label={t("contact.label")}
          description={t("contact.labelText")}
          value={form.label}
          onChange={(label) => change({ label }, "label")}
          errors={problems.localized("label")}
          maxLength={60}
        />
        <PlainField id={iconId} label={t("contact.icon")} error={errors.icon}>
          <IconPicker
            id={iconId}
            labelledBy={`${iconId}-label`}
            value={icon}
            onChange={(chosen) => change({ icon: chosen }, "icon")}
            invalid={errors.icon !== undefined}
            describedBy={errors.icon === undefined ? undefined : `${iconId}-error`}
          />
        </PlainField>
      </FieldLock>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" className={ACTION} onClick={onClose}>
          {t("contact.cancel")}
        </Button>
        <Button type="submit" className={ACTION} disabled={saving}>
          {t(saving ? "pages.editor.saving" : "contact.save")}
        </Button>
      </div>
      <LeaveDialog
        open={blocker.status === "blocked"}
        title={t("contact.leaveQuestion")}
        text={t("contact.leaveText", {
          name: method ? localized(method.label) : t("contact.new"),
        })}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </form>
  );
}
