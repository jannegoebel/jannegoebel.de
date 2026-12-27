import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/_shadcn/ui/card.tsx";

/** Nothing here yet (design system: EmptyStates): icon in a square, title, one sentence, action. */
export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3">
        <span aria-hidden className="grid size-10 place-items-center bg-muted [&_svg]:size-5">
          {icon}
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="type-card-title">{title}</h2>
          {text && <p className="text-muted-foreground">{text}</p>}
        </div>
        {action}
      </CardContent>
    </Card>
  );
}
