import { useSyncExternalStore } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/_shadcn/ui/card.tsx";

// Development only, to compare with the design system side by side; therefore not translated.

const COLORS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "card-ring",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "primary-ink",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "success",
  "warning",
  "border",
  "input",
  "ring",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
];

// Full class names, so Tailwind finds them.
const TYPE_STYLES = [
  ["page-title", "type-page-title", "24px / 400"],
  ["app-title", "type-app-title", "18px / 400"],
  ["card-title", "type-card-title", "14px / 500"],
  ["ui", "type-ui", "12px / 500"],
  ["body", "type-body", "12px / 400"],
  ["input-mobile", "type-input-mobile", "16px / 400"],
  ["nav-mobile", "type-nav-mobile", "14px / 400"],
] as const;

const SPACES = [
  ["space-0-5", "w-0.5", "0.125rem"],
  ["space-1", "w-1", "0.25rem"],
  ["space-1-5", "w-1.5", "0.375rem"],
  ["space-2", "w-2", "0.5rem"],
  ["space-2-5", "w-2.5", "0.625rem"],
  ["space-3", "w-3", "0.75rem"],
  ["space-4", "w-4", "1rem"],
  ["space-6", "w-6", "1.5rem"],
] as const;

const CONTROLS = [
  ["control-xs", "h-control-xs", "1.5rem"],
  ["control-sm", "h-control-sm", "1.75rem"],
  ["control", "h-control", "2rem"],
  ["control-lg", "h-control-lg", "2.25rem"],
  ["control-touch", "h-control-touch", "2.5rem"],
] as const;

const SIZES = [
  ["sidebar", "w-sidebar", "16rem"],
  ["bottom-bar", "w-bottom-bar", "4rem"],
  ["editor-pane", "w-editor-pane", "28rem"],
] as const;

function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/** The variable's current value; follows theme changes. */
function useCssVariable(name: string): string {
  return useSyncExternalStore(subscribeToTheme, () =>
    getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim(),
  );
}

export function TokenSheet() {
  return (
    <>
      <Section title="Farben">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          {COLORS.map((name) => (
            <Swatch key={name} name={name} />
          ))}
        </ul>
      </Section>

      <Section title="Schriftstile">
        <ul className="flex flex-col gap-3">
          {TYPE_STYLES.map(([name, className, spec]) => (
            <li key={name} className="flex flex-col gap-0.5">
              <span className={className}>Seiten veröffentlichen</span>
              <span className="text-muted-foreground">
                {name} · {spec}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Abstände">
        <Bars
          items={SPACES}
          bar={(className) => <span className={`h-4 bg-primary ${className}`} />}
        />
      </Section>

      <Section title="Steuerelement-Höhen">
        <Bars
          items={CONTROLS}
          bar={(className) => (
            <span className={`w-16 bg-secondary ring-1 ring-border ${className}`} />
          )}
        />
      </Section>

      <Section title="Größen">
        <Bars
          items={SIZES}
          bar={(className) => (
            <span className={`h-2 max-w-full bg-muted-foreground ${className}`} />
          )}
        />
      </Section>

      <Section title="Ecken und Schatten">
        <div className="flex flex-wrap items-center gap-6">
          <Sample label="radius-none">
            <span className="block size-10 bg-secondary ring-1 ring-border" />
          </Sample>
          <Sample label="radius-full">
            <span className="block size-10 rounded-full bg-secondary ring-1 ring-border" />
          </Sample>
          <Sample label="shadow-menu">
            <span className="block size-10 bg-popover shadow-menu ring-1 ring-card-ring" />
          </Sample>
        </div>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Swatch({ name }: { name: string }) {
  const value = useCssVariable(name);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
      <span className="size-10 ring-1 ring-card-ring" style={{ background: `var(--${name})` }} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate type-ui">{name}</span>
        <span className="truncate text-muted-foreground" title={value}>
          {value}
        </span>
      </span>
    </li>
  );
}

function Bars({
  items,
  bar,
}: {
  items: readonly (readonly [string, string, string])[];
  bar: (className: string) => React.ReactNode;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map(([name, className, value]) => (
        <li key={name} className="grid grid-cols-[9rem_minmax(0,1fr)] items-center gap-3">
          <span className="truncate">
            {name} <span className="text-muted-foreground">{value}</span>
          </span>
          <span className="flex min-w-0">{bar(className)}</span>
        </li>
      ))}
    </ul>
  );
}

function Sample({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1">
      {children}
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}
