import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { selectData } from "@/lib/api/client.ts";
import { getStatusOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { setLanguage } from "@/lib/i18n/i18n.ts";
import { LANGUAGES } from "@/lib/i18n/languages.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { THEMES, type Theme } from "@/lib/theme/theme.ts";
import { useTheme } from "@/lib/theme/use-theme.ts";

export const Route = createFileRoute("/")({ component: ThemeSample });

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

// A sample of theme, language and the API client until the status page (D6) replaces it.
function ThemeSample() {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const translateError = useTranslateError();
  const status = useQuery({ ...getStatusOptions(), select: selectData });

  return (
    <main className="mx-auto flex max-w-[80ch] flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="type-page-title">Dashboard</h1>
        <p className="text-muted-foreground">jannegoebel.de</p>
      </header>

      <section
        className="flex flex-col gap-3 bg-card p-4 ring-1 ring-card-ring"
        data-testid="status"
      >
        <h2 className="type-card-title">API</h2>
        {status.isPending && <p className="text-muted-foreground">…</p>}
        {status.isError && (
          <p className="text-destructive">
            <code>{errorCode(status.error)}</code>: {translateError(errorCode(status.error))}
          </p>
        )}
        {status.data && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {Object.entries(status.data).map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground">{key}</dt>
                <dd>{value ?? "–"}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section className="flex flex-col gap-3 bg-card p-4 ring-1 ring-card-ring">
        <h2 className="type-card-title">{t("theme.label")}</h2>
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
                {t(`theme.${value}`)}
              </Button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3 bg-card p-4 ring-1 ring-card-ring">
        <h2 className="type-card-title">{t("language.label")}</h2>
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map((language) => (
            <Button
              key={language}
              lang={language}
              variant={i18n.resolvedLanguage === language ? "secondary" : "ghost"}
              aria-pressed={i18n.resolvedLanguage === language}
              onClick={() => setLanguage(language)}
            >
              {t(`language.${language}`)}
            </Button>
          ))}
        </div>
        <ul className="flex flex-col gap-1 text-muted-foreground">
          {["validation_failed", "network_error", "some_new_code"].map((code) => (
            <li key={code}>
              <code className="text-foreground">{code}</code>: {translateError(code)}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
