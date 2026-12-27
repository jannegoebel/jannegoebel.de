# e2e

End-to-End-Tests von Website, Dashboard und API mit Playwright (Chromium). Jeder Test läuft in vier Projekten, eins pro [Referenz-Gerät](../../docs/app.md#referenz-geräte): `iphone`, `ipad`, `macbook`, `4k`.

```sh
pnpm --filter e2e browser:install   # einmalig, lädt Chromium
pnpm e2e                            # alles
pnpm e2e --project iphone tests/mailpit.spec.ts
pnpm --filter e2e report            # HTML-Report des letzten Laufs
```

`pnpm e2e` (`scripts/run.ts`) startet die Dienste aus `infrastructure/compose.e2e.yml`, baut alle Apps, führt Playwright aus und räumt die Dienste wieder ab, auch nach einem Fehler oder Ctrl+C. Alles läuft auf eigenen Ports neben der Entwicklung (`src/environment.ts`), die Daten liegen im Arbeitsspeicher und sind bei jedem Lauf frisch. Ist ein Port belegt, bricht der Lauf ab.

## Der eine Nutzer

Vor allen anderen läuft das Projekt `setup` (`tests/auth.setup.ts`). Es liest den Setup-Code aus dem Log des API, das dafür nach `API_LOG` kopiert wird, richtet den Nutzer aus `E2E_USER` über die Setup-Seiten ein und bestätigt die Adresse mit dem Link aus Mailpit. Die Setup-Seiten sind danach geschlossen, deshalb prüft es jede auf allen Geräten in beiden Themes (`onEveryDevice` aus `src/devices.ts`). Die Session liegt danach in `.auth/user.json`; die Projekte der Geräte starten damit angemeldet. Ein Test ohne Session nutzt `test.use(SIGNED_OUT)`.

- Die Limits pro IP bleiben an. Wer sich anmeldet, wird mit `ownClientIp(page)` ein Client mit eigener IP (`X-Forwarded-For`, dem das E2E-API vertraut).
- Tests, die den Nutzer ändern (Sprache, zweiter Faktor, Links, Passwort), liegen in `tests/user/`. Das Projekt `user` führt sie mit einem Worker nacheinander aus, nach allen anderen, und sie stellen den alten Zustand wieder her.
- Beendet ein Test alle anderen Sessions, etwa durch ein neues Passwort, legt `renewSharedSession(browser)` aus `src/session.ts` danach eine neue gemeinsame Session an. Einen eigenen angemeldeten Browser gibt `signedInBrowser(browser)`.
- Das API schickt derselben Person höchstens einen Link pro Minute. `skipMailSpacing(userId)` aus `src/redis.ts` überspringt die Wartezeit zwischen zwei Tests.

## Neue Seiten prüfen

Jede neue Seite bekommt eine Zeile in `PAGES` in `tests/visual.spec.ts`. Damit läuft sie auf allen vier Geräten in beiden Themes und wird auf Überlauf und Fehler in der Browser-Konsole geprüft. Verhalten steht in eigenen Tests (`website.spec.ts`, `dashboard.spec.ts`, `api.spec.ts`).

Die Screenshots liegen nach dem Lauf unter `test-results/screenshots/<gerät>/` und im HTML-Report. Sie werden nicht automatisch verglichen, sondern angesehen.

## Bausteine

| Datei                   | Inhalt                                                                                                                                                                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/overflow.ts`       | `expectNoHorizontalOverflow(page)`: nichts ragt seitlich hinaus, auch nicht in Boxen, die ihren Inhalt abschneiden. Boxen, die bewusst seitlich scrollen, tragen im Code `data-scroll-x`                                                                  |
| `src/themes.ts`         | `forEachTheme(theme => …)`: visuelle Tests in Hell und Dunkel. Tests von Verhalten brauchen es nicht                                                                                                                                                      |
| `src/screenshot.ts`     | `saveScreenshot(page, name)`: die ganze Seite, auch was in `main` unterhalb des Viewports liegt                                                                                                                                                           |
| `src/browser-errors.ts` | `collectBrowserErrors(page)`: Ausnahmen und Konsolen-Fehler                                                                                                                                                                                               |
| `src/mailpit.ts`        | `waitForMailTo`, `waitForMailMatching`, `mailsTo`, `deleteMailsTo`. Tests laufen parallel und teilen sich ein Postfach, deshalb nutzt jeder Test eine eigene Adresse, z. B. mit `randomUUID()`; nur die Mails des einen Nutzers gehen an `E2E_USER.email` |
| `src/client.ts`         | `ownClientIp(page)` und `SIGNED_OUT`                                                                                                                                                                                                                      |
| `src/session.ts`        | `signIn(page)`, `signedInBrowser(browser)` und `renewSharedSession(browser)`                                                                                                                                                                              |
| `src/devices.ts`        | `onEveryDevice(page, name, ready)`: Screenshots einer Seite in allen Geräten und beiden Themes. Mit `reload: false` bleibt ein geöffneter Dialog stehen                                                                                                   |
| `src/legal-pages.ts`    | `resetLegalPages()`: Rechtstexte wie vor ihrer ersten Version. Geht direkt an die Datenbank, weil das API Versionen nicht löscht                                                                                                                          |
