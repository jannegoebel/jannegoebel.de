import type { ReactNode } from "react";

/**
 * A row of a settings card: title with a state, a line below, one action. From sm the action stands
 * at the right, below it under the text.
 */
export function SettingRow({
  icon,
  title,
  badge,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  badge?: ReactNode;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-t py-3 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {icon && (
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center bg-muted [&_svg]:size-4"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 type-ui">
            {title}
            {badge}
          </p>
          <p className="wrap-anywhere text-muted-foreground">{text}</p>
        </div>
      </div>
      {action && <div className={icon ? "pl-9 sm:pl-0" : undefined}>{action}</div>}
    </div>
  );
}
