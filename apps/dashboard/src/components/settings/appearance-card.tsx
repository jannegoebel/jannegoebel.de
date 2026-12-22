import { Monitor, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getMeQueryKey, updateMeMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { setLanguage } from "@/lib/i18n/i18n.ts";
import { LANGUAGES, type Language } from "@/lib/i18n/languages.ts";
import { THEMES, type Theme } from "@/lib/theme/theme.ts";
import { useTheme } from "@/lib/theme/use-theme.ts";

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

/**
 * Theme and language. The theme belongs to this browser; the language to the account, so the mails
 * speak it, too.
 */
export function AppearanceCard() {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const updateMe = useMutation({
    ...updateMeMutation(),
    onSuccess: (result) => queryClient.setQueryData(getMeQueryKey(), result),
  });
  const chooseLanguage = (language: Language) => {
    // At once here, and for the sign-in page of this browser; the account follows.
    setLanguage(language);
    updateMe.mutate({ body: { language } });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("appearance.title")}</CardTitle>
        <CardDescription>{t("appearance.description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Choice label={t("theme.label")}>
          {THEMES.map((value) => {
            const Icon = THEME_ICONS[value];
            return (
              <Button
                key={value}
                variant={theme === value ? "secondary" : "ghost"}
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
              >
                <Icon aria-hidden />
                {t(`theme.${value}`)}
              </Button>
            );
          })}
        </Choice>
        <Choice label={t("language.label")}>
          {LANGUAGES.map((language) => (
            <Button
              key={language}
              lang={language}
              variant={i18n.resolvedLanguage === language ? "secondary" : "ghost"}
              aria-pressed={i18n.resolvedLanguage === language}
              onClick={() => chooseLanguage(language)}
            >
              {t(`language.${language}`)}
            </Button>
          ))}
        </Choice>
      </CardContent>
    </Card>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p className="type-ui">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
