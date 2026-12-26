import { ToggleGroup, ToggleGroupItem } from "@/components/_shadcn/ui/toggle-group.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";

/**
 * One of a few values side by side (design system: the `ds-tabs` of H2–H4, Text/Breit/Voll, Ja/
 * Nein): a muted track with the chosen value raised, like the language tabs. One value is always
 * chosen; pressing it again changes nothing. The label names the group by `labelledBy`.
 */
export function SegmentedControl<T extends string>({
  id,
  labelledBy,
  value,
  options,
  onChange,
  invalid = false,
  disabled = false,
  fill = true,
  className,
}: {
  id?: string;
  labelledBy: string;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
  invalid?: boolean;
  disabled?: boolean;
  /** As wide as the field; otherwise as wide as its values. */
  fill?: boolean;
  className?: string;
}) {
  return (
    <ToggleGroup
      id={id}
      // "Go to field" focuses the group.
      tabIndex={-1}
      aria-labelledby={labelledBy}
      aria-invalid={invalid || undefined}
      spacing={0}
      disabled={disabled}
      className={cn(
        "h-control-touch bg-muted p-[3px] outline-none md:h-control",
        // A field stretches its children; `!` keeps the track as wide as its values.
        fill ? "w-full" : "w-fit!",
        className,
      )}
      value={[value]}
      onValueChange={([next]) => {
        if (next !== undefined) onChange(next as T);
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={cn(
            "h-full border border-transparent px-3 text-foreground/60 hover:bg-transparent hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground dark:text-muted-foreground dark:aria-pressed:border-input dark:aria-pressed:bg-input/30",
            fill && "flex-auto",
          )}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
