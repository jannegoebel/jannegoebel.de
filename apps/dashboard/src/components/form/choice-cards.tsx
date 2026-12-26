import { RadioGroup, RadioGroupItem } from "@/components/_shadcn/ui/radio-group.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";

/** One of a few kinds that need a line of explanation each (design system: Choice). */
export function ChoiceCards<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  className,
}: {
  id?: string;
  label: string;
  value: T;
  options: { value: T; label: string; text: string }[];
  onChange: (value: T) => void;
  /** The columns, e.g. `sm:grid-cols-2`; one below the other without it. */
  className?: string;
}) {
  return (
    <RadioGroup
      id={id}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      aria-label={label}
      className={cn("grid gap-2", className)}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            "grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 border p-3",
            value === option.value && "ring-2 ring-primary",
          )}
        >
          <RadioGroupItem value={option.value} className="mt-0.5" />
          <span className="type-ui">{option.label}</span>
          <span className="col-start-2 text-muted-foreground">{option.text}</span>
        </label>
      ))}
    </RadioGroup>
  );
}
