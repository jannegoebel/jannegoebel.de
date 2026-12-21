# e2e

End-to-End-Tests von Website, Dashboard und API mit Playwright (Chromium). Jeder Test läuft in vier Projekten, eins pro [Referenz-Gerät](../../docs/app.md#referenz-geräte): `iphone`, `ipad`, `macbook`, `4k`.

```sh
pnpm --filter e2e browser:install   # einmalig, lädt Chromium
pnpm e2e                            # alles
pnpm e2e --project iphone tests/mailpit.spec.ts
pnpm --filter e2e report            # HTML-Report des letzten Laufs
```

`pnpm e2e` (`scripts/run.ts`) startet die Dienste aus `infrastructure/compose.e2e.yml`, baut alle Apps, führt Playwright aus und räumt die Dienste wieder ab, auch nach einem Fehler oder Ctrl+C. Alles läuft auf eigenen Ports neben der Entwicklung (`src/environment.ts`), die Daten liegen im Arbeitsspeicher und sind bei jedem Lauf frisch. Ist ein Port belegt, bricht der Lauf ab.

## Neue Seiten prüfen

Jede neue Seite bekommt eine Zeile in `PAGES` in `tests/visual.spec.ts`. Damit läuft sie auf allen vier Geräten in beiden Themes und wird auf Überlauf und Fehler in der Browser-Konsole geprüft. Verhalten steht in eigenen Tests (`website.spec.ts`, `dashboard.spec.ts`, `api.spec.ts`).

Die Screenshots liegen nach dem Lauf unter `test-results/screenshots/<gerät>/` und im HTML-Report. Sie werden nicht automatisch verglichen, sondern angesehen.

## Bausteine

| Datei                   | Inhalt                                                                                                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/overflow.ts`       | `expectNoHorizontalOverflow(page)`: nichts ragt seitlich hinaus, auch nicht in Boxen, die ihren Inhalt abschneiden. Boxen, die bewusst seitlich scrollen, tragen im Code `data-scroll-x` |
| `src/themes.ts`         | `forEachTheme(theme => …)`: visuelle Tests in Hell und Dunkel. Tests von Verhalten brauchen es nicht                                                                                     |
| `src/screenshot.ts`     | `saveScreenshot(page, name)`: die ganze Seite, auch was in `main` unterhalb des Viewports liegt                                                                                          |
| `src/browser-errors.ts` | `collectBrowserErrors(page)`: Ausnahmen und Konsolen-Fehler                                                                                                                              |
| `src/mailpit.ts`        | `waitForMailTo`, `mailsTo`, `deleteMailsTo`. Tests laufen parallel und teilen sich ein Postfach, deshalb nutzt jeder Test eine eigene Adresse, z. B. mit `randomUUID()`                  |
