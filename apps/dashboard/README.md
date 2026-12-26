# dashboard

Das private Dashboard von jannegoebel.de: Vite 8, React 19 mit React Compiler, TypeScript 7. Konzept und Plan stehen in [`docs/`](../../docs/), das Aussehen im [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS).

Der Dev-Server läuft auf http://127.0.0.1:5110, auf demselben Host wie das API, damit dessen Session-Cookie ab Phase 1 funktioniert. Suchmaschinen sind ausgesperrt (`robots.txt` und `noindex`).

## Konfiguration

Das Dashboard wird einmal gebaut und läuft in jeder Umgebung. Die Umgebung steht in `/config.js`, das `index.html` vor der App lädt; `src/config.ts` liest und prüft es.

| Variable      | Inhalt                                   |
| ------------- | ---------------------------------------- |
| `API_URL`     | Das API, z. B. http://127.0.0.1:4110     |
| `WEBSITE_URL` | Die Website, für Links aus dem Dashboard |

In `dev` und `preview` liefert das Vite-Plugin `plugins/runtime-config.ts` die Datei aus `environments/.env.<mode>` (Vorlage: `.env.example`); Variablen aus der Shell haben Vorrang. Fehlt ein Wert oder ist er keine http(s)-URL, startet der Server nicht. `preview` läuft im Modus `production` und braucht die Variablen deshalb aus der Shell oder `--mode development`. In Produktion schreibt der ausliefernde Server die Datei (Phase 6).

## API-Client

`src/lib/api/internal/` ist aus `apps/api/openapi/internal.json` generiert (`pnpm api:generate` an der Wurzel, siehe [`tools/api-client`](../../tools/api-client/)) und wird nicht von Hand geändert. Abfragen laufen über die generierten Query-Options:

```ts
const status = useQuery({ ...getStatusOptions(), select: selectData });
```

`selectData` packt den Envelope aus. Jeder Fehler ist ein `ApiError` mit `code`, `status`, `issues` und `requestId`; ist das API nicht erreichbar, lautet der Code `network_error`. `errorCode(error)` liest den Code aus jedem Fehler, `useTranslateError()` macht daraus Text. Die Typprüfung scheitert, wenn ein Code aus der Spec keine Übersetzung in `src/locales/*/errors.json` hat.

## Theme

`src/index.css` enthält die Werte aus dem Design-System (`tokens.css`) für Hell und Dunkel, die Breakpoints `sm` 740px, `md` 1150px und `4xl` 2560px (ab dort wächst alles in rem um 25 %) und die Schriftstile als `type-*`-Utilities. Komponenten kommen über `pnpm exec shadcn add <name>` nach `src/components/_shadcn` (Base UI, Stil lyra) und werden nicht von Hand formatiert. Orange als Text ist immer `text-primary-ink`, nie `text-primary`.

Das Theme (System, Hell, Dunkel) gilt pro Browser; ein Inline-Script in `index.html` setzt `.dark` vor dem ersten Zeichnen.

`src/preview.css` ist das Aussehen der Website für die Vorschau einer Page: Tokens, Schrift und Base-Layer aus `@jg/tokens`, dazu die Klassen aus `packages/blocks`. Es lädt nur in das iframe von `PreviewDocument` (`src/components/preview/`); `/dev/preview` zeigt es mit einer Beispiel-Page, sofern die Umgebung Dev-Routen hat.

## Shell

`src/components/shell/` enthält den Rahmen: ab `md` die Sidebar, darunter die untere Leiste mit fünf Bereichen. Nur `main` scrollt. Die Einträge stehen in `navigation.ts`; ein Bereich erscheint dort erst, wenn es seine Seite gibt. Im Kopf der Sidebar steht ein Profilbild, bei jedem Laden zufällig gewählt, ohne Bilder das Logo. Seiten nutzen `Page` (Titel, Padding, höchstens 80ch bzw. 120rem breit) und Cards von shadcn.

In der Entwicklung zeigt `/dev/tokens` alle Farben, Schriftstile, Abstände und Größen zum Vergleich mit dem Design-System. Im Produktions-Build zeigt die Route die Not-found-Seite.

## Routen und Daten

Routen sind Dateien unter `src/routes/` (TanStack Router). Das Vite-Plugin erzeugt daraus `src/routeTree.gen.ts`, das committet wird, damit die Typprüfung ohne vorherigen Build läuft. Fehler und unbekannte Adressen fängt die Root-Route ab.

TanStack Query wiederholt fehlgeschlagene Lesezugriffe höchstens zweimal, nie nach einem 4xx; Schreibzugriffe werden nie wiederholt und scheitern ohne Netz sofort, statt zu warten.

## Anmeldung

Seiten vor der Anmeldung (`/sign-in`, `/sign-in/code`, `/setup`, `/check-mail`, `/request-link`, `/magic-link`, `/verify-email`, `/reset-password`, `/link-expired`) haben keine Shell und nutzen `AuthPage` aus `src/components/auth/`. Alle anderen liegen unter `src/routes/_app/`: Dessen `beforeLoad` verlangt einen angemeldeten Nutzer und führt sonst zum Setup oder zur Anmeldung, mit `returnTo` zurück zur gewünschten Seite. `safeReturnTo` lässt dabei nur Pfade des Dashboards zu.

- Wer angemeldet ist, sagt `/me` über den generierten Client. Ob überhaupt eine Session besteht, fragt das Dashboard vorher bei better-auth (`get-session`), das ohne Session `200` antwortet; so erscheint kein fehlgeschlagener Aufruf in der Konsole.
- Anmelden, Codes, Links und Passwörter laufen über den Client von better-auth (`src/lib/auth/auth-client.ts`). `authRequest(...)` macht aus seinen Fehlern `ApiError`s mit eigenen Codes in `snake_case`, die `errors.json` übersetzt; die Typprüfung findet fehlende Texte.
- Antwortet irgendeine Abfrage mit `unauthorized`, etwa weil die Session auf einem anderen Gerät beendet wurde, leert das Dashboard den Cache und führt zur Anmeldung.
- Angemeldet gilt die Sprache des Kontos statt der des Browsers; das Profil auf der Kontoseite ändert sie.
- Links aus Mails tragen das Token im Fragment. `useLinkToken` nimmt es beim Öffnen aus der Adresszeile; fehlt es, geht es zu „Link abgelaufen".

## Konto

`/account` setzt sich aus den Cards in `src/components/account/` zusammen: Profil, Anmeldung, Sessions und Darstellung. Änderungen an der Anmeldung (Passwort, Code, Google) laufen über `useFreshSignIn()`: `guard` öffnet den Dialog der Änderung nur, wenn die aktuelle Session jünger als eine Stunde ist (`signedInAt` aus `/me/sessions`), sonst den Dialog zur neuen Anmeldung, der mit `returnTo` zurückführt. `stale` zeigt denselben Dialog, wenn das API trotzdem `session_not_fresh` meldet. Dialoge mit Formular nutzen `ActionDialog`, Zeilen mit Aktion `SettingRow`.

## Audit-Log

`/audit-log` liest `GET /internal/v1/audit-events` seitenweise mit `useInfiniteQuery`. Der Filter steht in der Adresse (`?type=`, `?outcome=`), damit ein Alert auf passende Einträge verweisen kann. Texte zu einem Ereignis liefert `useEventText()` aus `src/components/audit-log/`; ein neuer Typ im API scheitert an der Typprüfung, bis er dort und in `common.json` steht.

## Formulare

TanStack Form mit `TextField` und `CodeField` aus `src/components/form/`. Fehler eines Felds erscheinen, sobald es verlassen oder das Formular gesendet wurde. Fehler des API kommen mit `applyIssues(form, error, useIssueText())` an ihr Feld und verschwinden, wenn sich der Wert ändert; alle anderen zeigt `FormError` über der Hauptaktion. Auf `rate_limited` zählt der Button mit `useCountdown` herunter, statt erneut zu scheitern.

## Markdown-Feld

`MarkdownField` ist ein Feld in beiden Sprachen mit dem Editor aus `src/components/markdown-editor/` (CodeMirror 6, eigener Chunk). Bilder kommen per Drop, Paste oder „Bild einfügen“ hinein. Bis ein Bild `ready` ist, steht an seiner Stelle ein Platzhalter, der nicht zum Text gehört; erst dann folgt `![](upload:<id>)`. Lässt sich der Code des Editors nicht laden, steht dort ein einfaches Textfeld (`onDemand` aus `src/lib/on-demand.ts`; die Vorschau nutzt es über `PreviewCode`). `/dev/markdown-editor` zeigt den Editor mit vorgetäuschten Uploads.

## Speichern im Seiteneditor

Der Editor speichert von selbst: 1,5 Sekunden nach der letzten Änderung, beim durchgehenden Tippen spätestens nach 10, und sofort mit Strg/⌘ + S. Den Ablauf steuert `src/lib/content/autosave.ts`, ohne React; `useDraftAutosave` daneben verbindet ihn mit React, `useAutosave` in `src/components/pages/editor/` mit der Page. Was das API antwortet, ersetzt nie den Text auf dem Bildschirm. Ein ungültiger Entwurf wird nicht gesendet, ein Konflikt hält das Speichern an, bis neu geladen wird, und ohne Netz folgen neue Versuche. Ein Konflikt ist es nur, wenn das API einen fremden Entwurf hat: Nach `page_conflict` vergleicht der Editor ihn mit dem, was er selbst gesendet hat. Veröffentlichen, Verwerfen und Wiederherstellen laufen mit `revision` über `autosave.perform`; geht ihre Antwort verloren, speichert der Editor noch einmal, was er zeigt. Die Page im Editor wechselt nur mit „Neu laden“, ein fehlgeschlagener Abruf im Hintergrund schließt ihn nicht. Alles noch nicht Gespeicherte liegt mit `revision` in `localStorage` (`useDraftBackup`) und wird beim nächsten Öffnen angeboten.

## Live-Vorschau

`PagePreview` (`src/components/preview/`) zeigt den Entwurf im Speicher, wie ihn die Website zeigt: aufgelöst mit `resolvePageContent`, gerendert mit `PageView`, in einem iframe in der Größe eines Referenz-Geräts. Tippen braucht deshalb weder Reload noch API; nur die Bilder kommen einmal über `GET /uploads?ids=`. Ab `md` steht die Vorschau neben den Tabs, darunter ist sie der dritte. Karussells blättern wie auf der Website (`@jg/blocks/carousel`). Ein Klick auf einen Block öffnet sein Formular, der offene Block ist umrandet.

## Versionen

„Versionen“ in der Leiste (unter `md` im Menü) legt `VersionList` über die Tabs; in der Adresse steht `?versions=true` oder die Id der gewählten Version. `PagePreview` zeigt dann deren Inhalt statt des Entwurfs, nur zum Ansehen, mit dem `VersionStrip` darüber. Wiederherstellen ersetzt den Entwurf wie „Verwerfen“: Das Speichern wartet, solange die Rückfrage offen ist, und die Formulare beginnen neu.

## Vorlagen

Der Tab „Vorlagen“ in den Einstellungen eines Multitons und der Editor einer Vorlage liegen in `src/components/templates/`. `TemplateEditor` nutzt Block-Liste und Vorschau (`TemplatePreview`) des Seiteneditors, speichert aber nur mit „Speichern“ oder Strg/⌘ + S und fragt beim Verlassen nach, weil jede Änderung sofort für neue Unterseiten gilt. „Als Vorlage speichern“ im Menü einer Unterseite kopiert ihre Blocks.

## Module

Lebenslauf (`/resume`), Kontakt (`/contact`) und Profilbilder (`/profile-images`) haben keinen Entwurf: „Speichern“ gilt sofort auf der Website. Unter `md` führt `/modules` zu ihnen. Was ein Formular zeigt, prüft und sendet, steht ohne React in `src/lib/modules/` und ist dort mit Unit-Tests belegt; die Oberfläche liegt in `src/components/resume/`, `contact/` und `icons/`.

- `useManualSave` weiß, ob etwas ungespeichert ist, und hält das Verlassen an, bis `LeaveDialog` beantwortet ist; auch der Editor einer Vorlage nutzt es. `useSaveShortcut` legt Strg/⌘ + S darauf.
- `useFormProblems` zeigt eigene Prüfungen und die des API am selben Feld und setzt den Fokus auf das erste. Eine Meldung verschwindet, wenn sich der Wert ändert.
- `IconPicker` sucht im API und zeigt ohne Suche die häufigen Icons. `IconGraphic` zeichnet, was das API liefert; das Dashboard enthält selbst keinen Icon-Satz.
- Uploads nennen ihren Zweck (`purpose`), etwa `logo` oder `profile-image`. Ein Eintrag nimmt nur Bilder mit seinem Zweck.

## Rechtstexte

Impressum und Datenschutz (`/legal-pages/imprint`, `/legal-pages/privacy`) haben einen Entwurf wie eine Page. `LegalEditor` in `src/components/legal-pages/` speichert mit `useDraftAutosave` und nutzt aus dem Seiteneditor `useDraftBackup`, `useLeaveSaved`, `useHeldQuestion`, `useVersionsFocus` und die Hinweise aus `editor-alerts.tsx`. `LegalPreview` rendert mit `LegalView` aus `@jg/blocks`.

- Veröffentlichen fragt nach dem Stand-Datum; `dayProblem` in `src/lib/modules/effective-date.ts` prüft es vorab, das API noch einmal. Eine Version lässt sich danach weder ändern noch löschen.
- Texte zeigen keine Bilder: `MarkdownField` bekommt `images={false}` und lehnt hineingezogene mit einem Hinweis ab.
- `UnpublishedHint` steht in der Übersicht und über der Liste, solange ein Text nie veröffentlicht wurde.

## Block-Liste

`src/components/blocks/` ist der Tab „Inhalt“ einer Page. `BlockList` hält, was offen ist und gezogen wird; `block-tree.ts` ändert die Blocks (Page und Spalten) mit reinen Funktionen, `block-drag.ts` findet die Einfügestelle. Formulare ordnen ihre Felder nach der eigenen Breite an (`@container`), nicht nach dem Fenster.

## Sprachen

Deutsch und Englisch über i18next, ein Namespace pro Bereich unter `src/locales/<sprache>/` (`common`, `errors`). Vor der Anmeldung kommt die Sprache aus dem Browser, Fallback ist Deutsch; danach die des Kontos. Fehlt ein Key in einer Sprache oder ist ein Key in `t()` unbekannt, scheitert die Typprüfung. API-Fehlercodes zeigt `useTranslateError()` an, außerhalb von Komponenten `translateError()`.

## Skripte

Aufruf aus dem Repo mit `pnpm --filter dashboard <skript>`.

| Skript                   | Was es tut                                                               |
| ------------------------ | ------------------------------------------------------------------------ |
| `dev`                    | Vite-Dev-Server                                                          |
| `build`                  | Typprüfung und Produktions-Build nach `dist`                             |
| `preview`                | Liefert den Build auf demselben Port aus                                 |
| `check:types`            | Typprüfung von `src`, `vite.config.ts`, `plugins` und `test`             |
| `lint`                   | oxlint mit der Konfiguration an der Wurzel                               |
| `format`, `format:check` | oxfmt, schreibend oder prüfend                                           |
| `test`                   | Unit-Tests aus `test/` mit `node --test`; dort gilt der Alias `@/` nicht |
| `check`                  | Typen, Lint, Format und Unit-Tests                                       |
