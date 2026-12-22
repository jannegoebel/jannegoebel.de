import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { THEMES, type Theme } from "@/lib/theme/theme.ts";
import { useTheme } from "@/lib/theme/use-theme.ts";

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } satisfies Record<Theme, unknown>;

/** The theme of this browser; the language belongs to the account (profile). */
export function AppearanceCard() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("account.appearance.title")}</CardTitle>
        <CardDescription>{t("account.appearance.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={theme} onValueChange={(value) => setTheme(value as Theme)}>
          <TabsList aria-label={t("theme.label")} className="h-control-touch md:h-control">
            {THEMES.map((value) => {
              const Icon = THEME_ICONS[value];
              return (
                <TabsTrigger key={value} value={value}>
                  <Icon aria-hidden />
                  {t(`theme.${value}`)}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </CardContent>
    </Card>
  );
}
