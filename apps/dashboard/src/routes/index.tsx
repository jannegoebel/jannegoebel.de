import { createFileRoute } from "@tanstack/react-router";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { THEMES, type Theme } from "@/lib/theme/theme.ts";
import { useTheme } from "@/lib/theme/use-theme.ts";

export const Route = createFileRoute("/")({ component: ThemeSample });

const THEME_LABELS: Record<Theme, string> = { system: "System", light: "Hell", dark: "Dunkel" };
const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

// A sample of the theme until the status page (D6) replaces it.
function ThemeSample() {
  const { theme, setTheme } = useTheme();

  return (
    <main className="mx-auto flex max-w-[80ch] flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="type-page-title">Dashboard</h1>
        <p className="text-muted-foreground">
          jannegoebel.de · Theme und Schrift aus dem Design-System
        </p>
      </header>

      <section className="flex flex-col gap-3 bg-card p-4 ring-1 ring-card-ring">
        <h2 className="type-card-title">Theme</h2>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((value) => {
            const Icon = THEME_ICONS[value];
            return (
              <Button
                key={value}
                variant={theme === value ? "secondary" : "ghost"}
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
              >
                <Icon />
                {THEME_LABELS[value]}
              </Button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3 bg-card p-4 ring-1 ring-card-ring">
        <h2 className="type-card-title">Buttons</h2>
        <div className="flex flex-wrap gap-2">
          <Button>Veröffentlichen</Button>
          <Button variant="outline">Verwerfen</Button>
          <Button variant="secondary">Versionen</Button>
          <Button variant="ghost">Abbrechen</Button>
          <Button variant="destructive">Löschen</Button>
          <Button variant="link">Zur Website</Button>
        </div>
        <p>
          Zustände nur mit Wort: <span className="text-success">Veröffentlicht</span>,{" "}
          <span className="text-warning">Geändert</span>,{" "}
          <span className="text-destructive">Fehler</span>.{" "}
          <span className="text-primary-ink">Orange als Text</span> nutzt primary-ink.
        </p>
      </section>
    </main>
  );
}
