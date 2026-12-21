# Phase 0 – Fundament

Ziel: Das Monorepo hat die Grundlage, auf der jede spätere Phase aufbaut. API, Dashboard und Website starten lokal, sprechen über generierte Clients miteinander, zeigen ihren Status, und CI, Dependabot und CodeQL laufen. Fachlogik gibt es noch keine. Siehe [plan.md](../plan.md#0--fundament).

Grundlage ist die [Phase 0 von holzhacker](../../../holzhacker/holzhacker-docs/phases/0-foundation.md). Übernommen werden ihre Entscheidungen und Fundstücke; abweichend sind das Monorepo, die Website (Astro), die Design-Tokens, CI von Anfang an und die vier Referenz-Geräte.

## Entscheidungen dieser Phase

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Repo | Ein öffentliches Monorepo ([ADR 0002](../adr/0002-monorepo-gemeinsame-blocks.md), [ADR 0007](../adr/0007-oeffentliches-repo-ssh-deploy.md)). Wurzel ist dieser Ordner; `docs/` zieht mit ein | Docs und Code in einem Repo, ein Review pro Slice |
| Paketmanager | pnpm 12 mit Workspaces und einem `catalog:` für gemeinsame Versionen (React, TypeScript, zod, Tailwind, oxlint, oxfmt); `minimumReleaseAge` 7 Tage | Strikte Dependencies, eine Lockfile, keine Versionsdrift zwischen den Apps; frisch veröffentlichte, womöglich kompromittierte Versionen kommen nicht sofort ins Repo |
| Task-Runner | `pnpm -r` bzw. `pnpm --filter`, kein Turborepo | Drei Apps brauchen kein Caching; Turborepo kommt erst, wenn die CI-Laufzeit es verlangt |
| Runtime | Node 26, ESM | Wie holzhacker; natives `--env-file` |
| TypeScript | 7 für Typprüfung und Build in `apps/api`, `apps/dashboard` und den Packages | Wie holzhacker: Typprüfung über `tsc`, Ausführung über den `@oxc-node/core`-Loader |
| TypeScript in `apps/web` | TypeScript 6 als eigene Dev-Dependency: `astro check` verweigert TS 7 (Spike W1). Zurück zu TS 7 über `@astrojs/ts-content-mapper`, sobald TS 7.1 installierbar und der Mapper nicht mehr experimentell ist | Gleiches Problem wie bei hey-api in holzhacker (dort D6) |
| Tests | tap 21 mit deaktiviertem `@tapjs/typescript`, `@oxc-node/core` als Loader, Coverage erzwungen | Wie holzhacker. Nicht `tsx`, weil dessen einzeilige Ausgabe die Coverage verfälscht |
| Lint und Format | oxlint und oxfmt mit je einer Konfiguration an der Wurzel (`.oxlintrc.json` mit Overrides für Node und React, `.oxfmtrc.json`), ein Durchgang über das ganze Repo; `packages/config` enthält nur die tsconfigs | Eine Toolchain, eine Konfiguration; schneller als ein Lauf pro Workspace |
| URL-Scopes | `/internal/v1/…` (Session, Dashboard) und `/public/v1/…` (API-Key, Website) | Wie holzhacker; die Versionierung hält den Weg für native Apps offen |
| Fehlercodes | `snake_case`, z. B. `validation_failed` | Wie holzhacker |
| Zugriff | Jede Route setzt `config.access`: `anonymous`, `user` oder `consumer`. Phase 0 nutzt nur `anonymous`; Sessions kommen in Phase 1, API-Keys in Phase 3 | Ein Nutzer, keine Rollen ([ADR 0001](../adr/0001-ein-nutzer-reines-replacement.md)); deshalb weniger Stufen als in holzhacker |
| Ports (Entwicklung) | API `127.0.0.1:4110`, Dashboard `127.0.0.1:5110`, Website `127.0.0.1:4310`; MongoDB `27118`, Redis `6480`, Mailpit SMTP `1126` und UI `8126` | Gleicher Host, deshalb funktionieren die Session-Cookies in Phase 1. Kein Konflikt mit holzhacker (4183, 5183, 27117, 6479, 1125) |
| Ports (E2E) | API `4111`, Dashboard `5111`, Website `4311`; MongoDB `27119`, Redis `6481`, Mailpit `1127` / `8127` | E2E läuft lokal neben der Entwicklung, ohne deren Daten zu berühren |
| Generierte Clients | hey-api über `tools/api-client` mit eigenem TypeScript 6; der Dashboard-Client wird aus `openapi/internal.json` generiert, der Website-Client aus `openapi/public.json`. Beide werden committet und sind von Lint und Format ausgenommen | Wie holzhacker (D6); die Apps bauen auch ohne laufendes API |
| Design-Tokens | `packages/tokens` erzeugt CSS-Variablen und Tailwind-`@theme` aus der `tokens.json` des [Website-Design-Systems](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX). Das Dashboard-Theme steht in `apps/dashboard/src/index.css`, mit Werten aus dem [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS) | Eine Quelle pro Oberfläche; Blocks und Dashboard-Vorschau nutzen dieselben Website-Tokens |
| Schriften | Fontsource: `@fontsource/ibm-plex-mono` (Website) und `@fontsource-variable/jetbrains-mono` (Dashboard) | Selbst gehostet, kein Google-Fonts-Request (Datenschutz) |
| Themes | `.dark` auf `<html>`, gesetzt vor dem ersten Zeichnen; System, Hell, Dunkel; pro Browser gespeichert | Wie in v2; in den Design-Systemen entspricht das `data-theme` |
| Dashboard-Konfiguration | Zur Laufzeit über `/config.js` (`window.__APP_CONFIG__`); in der Entwicklung liefert ein Vite-Plugin die Datei aus der Env | Ein Image für alle Umgebungen (Phase 6) |
| Website-Konfiguration | `astro:env`: Server-Variablen zur Laufzeit, keine Secrets im Client-Bundle | Behebt Befund 2 der [Analyse](../analyse.md) |
| Version | Die Wurzel-`package.json` trägt `2.1.0-dev`; `/status` meldet Version und Commit (`GIT_COMMIT`, sonst `git rev-parse --short HEAD`) | release-please übernimmt in Phase 6 |
| Lokale Dienste | `docker-compose.dev.yml` mit MongoDB 8 als Replica Set, Redis 8 und Mailpit; `infrastructure/compose.e2e.yml` mit derselben Zusammensetzung auf den E2E-Ports und ohne Volumes | Wie holzhacker; E2E startet jedes Mal frisch |
| CI | GitHub Actions auf GitHub-hosted Runnern: `check` und `e2e` bei jedem Push und PR; Dependabot; CodeQL. Actions werden auf Commit-SHAs gepinnt | CRA-orientiert ab dem ersten Commit; kein Build, kein Release, kein Deploy |
| Referenz-Geräte | Playwright-Projekte `iphone` (402 × 874), `ipad` (820 × 1180), `macbook` (1470 × 956) und `4k` (3840 × 2160); jeder E2E-Test läuft in allen vier und prüft auf horizontalen Überlauf | [app.md](../app.md#referenz-geräte) |
| Nicht in dieser Phase | Auth, Sessions, Mail, Queues, Uploads, Storage, API-Keys, Blocks, Release, Deploy | Kommen in der Phase, die sie zuerst braucht |

## Struktur nach Phase 0

```
.
├── apps/
│   ├── api/              Fastify: config, logging, errors, http, infrastructure, modules/system
│   ├── dashboard/        Vite React: Shell-Grundgerüst, Status-Seite, /dev/tokens
│   ├── web/              Astro SSR: Layout, i18n-Routing, Platzhalter-Home, /dev/status, /dev/tokens
│   └── e2e/              Playwright: vier Geräte-Projekte, Overflow-Check, Smoke-Test
├── packages/
│   ├── config/           tsconfig-Basis, oxlint, oxfmt
│   └── tokens/           Website-Tokens → CSS-Variablen, Tailwind-@theme, Fonts
├── tools/
│   └── api-client/       hey-api mit TypeScript 6
├── infrastructure/
│   └── compose.e2e.yml
├── docs/
├── .github/              workflows/check.yml, workflows/e2e.yml, dependabot.yml
├── docker-compose.dev.yml
├── package.json          Skripte für das ganze Repo
├── pnpm-workspace.yaml   Workspaces und catalog
├── SECURITY.md
└── README.md
```

## Slices

Jeder Slice ist ein Commit auf `develop`. Du prüfst ihn, bevor er committet wird. Die Reihenfolge gilt innerhalb jeder Gruppe; Dashboard- und Website-Slices brauchen jeweils die exportierte OpenAPI-Spec aus A7.

### Monorepo (`M`)

**M1 – Repo und Workspace**
- `git init`, Branch `main` mit dem Stand der Docs, darauf `develop`
- `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `tools/*`) mit `catalog:`; Wurzel-`package.json` (`private`, `engines.node >= 26`, `packageManager: pnpm@12…`, Version `2.1.0-dev`)
- `.nvmrc`, `.gitignore` (inklusive `.env*` außer `.env.example`, `node_modules`, `dist`, `.astro`, `playwright-report`, `test-results`, `.tap`), `.editorconfig`
- `README.md`: Voraussetzungen (Node 26, pnpm, Docker), erster Start, Übersicht der Skripte und Ports
- `LICENSE`: Code unter MIT; alle Inhalte (Texte, Bilder, Fotos, Logos, Lebenslauf- und Quizdaten) © Janne Göbel, alle Rechte vorbehalten
- Prüfung: `pnpm install` läuft ohne Warnungen über fehlende Peers

**M2 – Gemeinsame Konfiguration (`packages/config`)**
- `packages/config`: `tsconfig/node.json` (ESM, `nodenext`, `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `rewriteRelativeImportExtensions`) und `tsconfig/react.json` für die Frontends
- An der Wurzel `.oxlintrc.json` (Overrides für Node und React, Regeln aus holzhacker, ohne die Storybook-Regeln aus Black Eagles v2) und `.oxfmtrc.json`; `docs/` und generierte Dateien sind ausgenommen
- Wurzel-Skripte: `dev`, `build`, `check:types`, `lint`, `format`, `format:check`, `test`, `check` (alles zusammen); `services:up` / `services:down` folgen in M3
- Prüfung: `pnpm check` läuft auf dem leeren Workspace durch

**M3 – Lokale Dienste**
- `docker-compose.dev.yml`: MongoDB 8 als Replica Set `rs0` mit Keyfile und Healthcheck, Redis 8 (`noeviction`, AOF) und Mailpit, alle Ports nur auf `127.0.0.1` und mit den Ports aus der Tabelle oben
- Zugangsdaten nur für die lokale Entwicklung, klar als solche gekennzeichnet
- Prüfung: `pnpm services:up` startet alle drei Dienste healthy; `rs.status().ok` ist 1

### Design-Tokens (`T`)

**T1 – `packages/tokens`**
- `src/website.tokens.json`: unverändert aus dem Website-Design-System kopiert (Quelle und Datum in der README)
- `pnpm --filter @jg/tokens build` erzeugt `css/tokens.css` (`:root` und `.dark`), `css/theme.css` (Tailwind-`@theme inline`, Breakpoints `sm` bis `4xl`, Schriftstile als Utilities `type-<name>`) und `css/fonts.css` (Fontsource-Imports der fünf Schnitte); ab `4xl` die Root-Schriftgröße 125 %
- Die erzeugten Dateien werden committet, wie die OpenAPI-Specs; ein Test schlägt fehl, wenn sie nicht zur JSON passen. So brauchen die Apps keinen vorgeschalteten Build-Schritt
- Tests mit dem Test-Runner von Node (`node --test`, TypeScript über Node's Type Stripping, Coverage erzwungen) statt tap: Das Package ist reine Logik ohne Loader-Bedarf. tap bleibt im API
- Prüfung: Die erzeugten Werte stimmen mit der `tokens.css` des Design-Systems überein, und Tailwind 4 erzeugt daraus die Utilities

### API (`apps/api`, `A`)

Die Slices A1 bis A8 übernehmen den Aufbau aus holzhacker. Abweichungen sind jeweils genannt.

**A1 – Scaffold**
- `package.json` (Skripte `dev`, `build`, `start`, `check:types`, `lint`, `format`, `format:check`, `test`, `check`), `tsconfig.json`, `tsconfig.build.json` auf Basis von `packages/config`. `lint` und `format` nutzen die Konfiguration an der Wurzel. Skripte kommen mit dem Slice, der sie braucht: `--env-file` für `dev` in A3, `openapi:export` in A7
- Relative Imports mit `.ts`-Endung, beim Build umgeschrieben
- Prüfung: `pnpm --filter api check:types` auf einem leeren `src/server.ts`

**A2 – Test-Tooling**
- tap mit `@oxc-node/core`, `@tapjs/typescript` deaktiviert, Coverage erzwungen; `prepare` führt `tap build` aus
- Ein Beispieltest (`src/lib/sample.ts`), der in A3 mit den ersten echten Tests wegfällt; React und der Reporter-Override aus holzhacker erst in Phase 1 mit react-email
- Prüfung: `pnpm --filter api test` läuft grün, eine ungetestete Funktion lässt ihn scheitern

**A3 – Env-Konfiguration**
- `src/config/environment.ts`: zod-Schema für `NODE_ENV`, `HOST`, `PORT`, `SERVER_URL`, `DASHBOARD_URL`, `WEBSITE_URL`, `LOG_LEVEL`, `TRUST_PROXY`, `MONGO_URL`, `MONGO_DATABASE`, `REDIS_URL`, `GIT_COMMIT`; einmal parsen, einfrieren, bei Fehlern mit lesbarer Liste beenden
- `environments/.env.example` mit den Entwicklungswerten; `.env.development` bleibt ignoriert; `dev` lädt sie mit `--env-file` (nicht `--env-file-if-exists`, das den Watch-Modus von Node 26 abstürzen lässt, wenn die Datei fehlt)
- Tests: gültige Konfiguration, jede fehlende oder ungültige Variable, Secrets erscheinen nie in der Fehlerausgabe

**A4 – Logging**
- pino: pretty in der Entwicklung, JSON sonst; Level aus der Konfiguration
- Request-ID aus `x-request-id` oder neu erzeugt, als Echo in der Antwort; unsichere IDs werden ersetzt
- Redaction nach Schlüsselname in jeder Tiefe (Passwörter, Secrets, Tokens, Cookies, `authorization`, API-Keys), in Feldern, Fehlern und Query-Strings wie `?token=`
- Tests: Redaction, Request-ID-Rundlauf

**A5 – Fehler und Envelope**
- `AppError`, `defineErrors` (Codes pro Modul mit Status, `only(...)` für die Codes einer Route), Kern-Codes: `validation_failed`, `bad_request`, `unauthorized`, `forbidden`, `not_found`, `conflict`, `payload_too_large`, `rate_limited`, `internal_server_error`
- Error-Handler: `{ ok: false, message, data: null }`, bei Validierungsfehlern zusätzlich `issues: [{ path, code }]`; 5xx als `error` mit Ursache geloggt, 4xx als `warn`
- `success(data)`, `ResultSchemaOf`, `ErrorResultSchemaOf`, `errorResponses(...)`
- Tests: jeder Kern-Code, Abbildung der zod-Issues, unbekannte Fehler geben nie ihre Nachricht preis

**A6 – App-Factory, Server, Infrastruktur**
- `createApplication(options)` mit injizierbarem MongoDB-Client und Redis sowie `connectInfrastructure: false` für den Spec-Export
- Plugins `database` (Start schlägt fehl, wenn das Replica Set nicht erreichbar ist), `redis`, `cors` (nur `DASHBOARD_URL`, mit Credentials)
- `bodyLimit` 1 MB (Uploads gehen später direkt in den Bucket)
- `server.ts` mit Graceful Shutdown über `close-with-grace`; ein fehlgeschlagener Start schließt, was schon verbunden war, und beendet mit Code 1
- Ein Redis-Ausfall nach dem Start wird einmal geloggt und bringt das API nicht zum Absturz
- Prüfung: `pnpm --filter api dev` startet gegen die Compose-Dienste

**A7 – Scopes, Status-Routen, OpenAPI**
- Scopes `/internal/v1` und `/public/v1`, jeder mit eigenem OpenAPI-Dokument und eigener Scalar-UI (`/internal/docs`, `/public/docs`); unbenutzte Schemas werden pro Dokument entfernt
- `config.access` an jeder Route; eine Route ohne die Angabe lässt den Start scheitern
- `GET /internal/v1/status` (`anonymous`): Version, Commit, Erreichbarkeit von MongoDB und Redis
- `GET /public/v1/status` (`anonymous`): Version
- `GET /health` außerhalb beider Scopes: 503, solange MongoDB oder Redis fehlen; nicht dokumentiert, nicht geloggt
- Scalar ohne Toolbar, AI-Agent, Werbung und Telemetrie; Operation-IDs sichtbar
- `pnpm --filter api openapi:export` schreibt `openapi/internal.json` und `openapi/public.json`; beide werden committet
- `info.version` der Dokumente ist die Vertragsversion `1`, nicht die Plattform-Version: Ein Release-Bump durch release-please darf die committeten Specs nicht veralten lassen. Version und Commit meldet `/internal/v1/status`
- Scalar lädt keine Schriften von seinem CDN (`withDefaultFonts: false`)

**A8 – Test-Harness und Contract-Test**
- `buildTestApp(t)`: die echte App mit `mongodb-memory-server` als Replica Set, eigener Datenbank und eigenem Redis-Präfix auf dem Compose-Redis, alles nach dem Test entfernt
- Contract-Test: Jede dokumentierte Route hat `operationId`, Tag, Summary, benannte Schemas, deklarierte Fehlercodes und `config.access` (exportiert als `x-access`); interne Routen sind nie `consumer`, öffentliche nie `user`, `user`-Routen deklarieren `unauthorized`; Schemas im Public-Dokument heißen `Public…` oder sind gemeinsam, und kein Feld darin heißt wie ein Secret; die exportierten Specs sind aktuell. Die Regeln für API-Keys (`api_key_invalid`, `rate_limited`, öffentliche Routen nur als `consumer`) kommen in Phase 3
- Integrationstests für die Status-Routen, 404 und Validierungsfehler
- Prüfung: `pnpm --filter api check` läuft durch

### Dashboard (`apps/dashboard`, `D`)

**D1 – Scaffold**
- Vite 8, React 19 mit React Compiler, TypeScript 7, Alias `@/`, Dev-Server `127.0.0.1:5110`
- Prüfung: `pnpm --filter dashboard build`

**D2 – shadcn, Theme, Schrift**
- `shadcn init` mit Base UI und Stil lyra, Basisfarbe neutral; Aliase `@/components/_shadcn` und `@/lib/_shadcn` (wie holzhacker)
- `src/index.css`: die Farbwerte aus dem Dashboard-Design-System in `:root` und `.dark`, dazu die v2.1-Ergänzungen `primary-ink`, `success`, `warning`, `card-ring`, `sidebar-primary` als Alias auf `primary`; Breakpoints `sm` 740px, `md` 1150px, `4xl` 2560px mit 125 % Root
- JetBrains Mono Variable über Fontsource (normal und kursiv)
- Icons: Lucide, wie im Design-System; das Preset lyra bringt Phosphor mit und wird darin überschrieben
- Theme-Provider: System, Hell, Dunkel; `.dark` vor dem ersten Zeichnen (Inline-Script in `index.html`)
- Prüfung: Die berechneten Werte stimmen in beiden Themes mit der `tokens.css` des Design-Systems überein

**D3 – Router und Query**
- TanStack Router (dateibasiert, typisiert) mit Fehler- und Not-found-Grenzen auf Root-Ebene
- TanStack Query mit Defaults: Retry nur für idempotente Anfragen, kein Retry bei 4xx

**D4 – Internationalisierung**
- i18next mit `de` und `en`, Namespaces pro Modul, zu Beginn `common` und `errors`
- Sprache aus dem Browser, Fallback `de`; ab Phase 1 übernimmt die Sprache des Nutzers
- `translateError(code)` für API-Fehlercodes, mit Fallback für unbekannte Codes; in Komponenten `useTranslateError()`, weil der React Compiler einen Aufruf ohne `t` als Abhängigkeit memoisiert und beim Sprachwechsel den alten Text behält
- Die Typprüfung scheitert, wenn ein Key in einer Sprache fehlt oder `t()` einen unbekannten Key bekommt

**D5 – Laufzeit-Konfiguration und API-Client**
- `src/config.ts` liest `window.__APP_CONFIG__` (`apiUrl`, `websiteUrl`) aus `/config.js` und prüft beide Werte, ohne zod im Bundle. Das Vite-Plugin `plugins/runtime-config.ts` liefert die Datei in Dev und Preview aus `environments/.env.<mode>` und der Shell, prüft sie mit zod und bricht mit den Namen der fehlerhaften Variablen ab; der Build enthält keine URL
- hey-api generiert aus `apps/api/openapi/internal.json` nach `src/lib/api/internal/` (TypeScript, SDK, Fetch-Client, zod, TanStack Query); ausgeführt über `tools/api-client`
- Die Typprüfung scheitert, wenn ein Fehlercode aus `internal.json` oder einer der Client-Codes (`network_error`, `service_unavailable`, `unknown`) keine Übersetzung in `errors` hat, und nennt die Codes. Die Codes liest `tools/api-client` aus der Spec nach `error-codes.gen.ts`
- Client-Konfiguration: Basis-URL aus der Laufzeit-Konfiguration, `credentials: "include"`, `selectData` packt den Envelope in Queries aus, jeder Fehler wird zum typisierten `ApiError` mit Code, Status, Issues und Request-ID; `network_error`, wenn das API nicht erreichbar ist. Die generierten Query-Options typisieren den Fehler als Envelope; `errorCode(error)` liest den Code aus jedem Fehler

**D6 – Shell-Grundgerüst und Status-Seite**
- Shell aus dem Design-System: Sidebar ab `md`, untere Leiste mit fünf Bereichen darunter (Labels ab `sm`); nur der Inhalt scrollt. Einträge späterer Phasen sind deaktivierte Platzhalter (50 %, nicht fokussierbar); die Gruppe „Inhalte“ kommt mit den Collections
- Übersicht unter `/` mit einer `Card` „System“ (Version, Commit, MongoDB und Redis als Badge mit Wort und Icon, Skeleton beim Laden, Alert mit „Erneut laden“, wenn das API nicht erreichbar ist) und einer `Card` „Darstellung“ mit Theme- und Sprachumschalter. Die 404-Seite erscheint in der Shell
- Logo im Sidebar-Kopf und Favicon: `avatar-mark-mono.png` aus dem Design-System (256 px, Graustufen); ersetzt das 1,6 MB große `favicon.svg` aus v2
- Card, Badge, Alert und Skeleton von shadcn, angepasst an das Design-System (`card-ring`, Zustands-Badges `success`/`warning`/`destructive`/`draft` mit 40-%-Rahmen, Alert mit farbigem Rahmen und Titel)
- `/dev/tokens` (nur in der Entwicklung): alle Farben mit aktuellem Wert, Schriftstile, Abstände, Steuerelement-Höhen, Größen, Ecken und Schatten zum Vergleich mit dem Design-System; im Produktions-Build zeigt die Route die Not-found-Seite (Status 200, weil der statische Server immer `index.html` liefert; den 404-Status setzt der Server in Phase 6), und das Token-Sheet ist nicht im Bundle
- Prüfung: Die Seite funktioniert in beiden Sprachen, beiden Themes und in allen vier Referenz-Geräten. Weil die Shell nur `main` scrollt, misst die Überlauf-Prüfung auch abgeschnittene Boxen und nicht nur das Dokument (wichtig für E1)

### Website (`apps/web`, `W`)

**W1 – Scaffold und TypeScript-Spike**
- Astro mit `@astrojs/node` (Modus `standalone`), `@astrojs/react` und Tailwind 4 über Vite; Dev-Server `127.0.0.1:4310`
- Spike: Läuft `astro check` mit TypeScript 7? **Ergebnis:** Nein. `astro check` bricht mit „does not currently support TypeScript 7.0“ ab, `@volar/language-service` verlangt TypeScript < 7. Astro verweist auf `@astrojs/ts-content-mapper`, mit dem `tsc` ab 7.1 `.astro`-Dateien prüft; TypeScript 7.1.2 ist seit dem 17.12.2026 veröffentlicht und wegen `minimumReleaseAge` frühestens ab dem 24.12. installierbar, der Mapper (0.2.1) ist experimentell und braucht `--runExternalCode`. `apps/web` bekommt deshalb TypeScript 6.0.3
- `astro check` erkennt Fehler in `.astro`, in `.tsx` und an den Props von Islands (Gegenprobe); oxlint prüft das Frontmatter, oxfmt kann `.astro` noch nicht formatieren
- `start` nimmt Host und Port aus `astro.config.ts`, `PORT` überschreibt sie (E2E); Astros Telemetrie ist in den Skripten abgeschaltet
- Prüfung: `pnpm --filter web build` und `pnpm --filter web check:types`

**W2 – Tokens, Layout, Themes**
- `packages/tokens` eingebunden (Variablen, `@theme`, Fonts)
- `Layout.astro`: App-Shell mit `100dvh`, Navigation und Footer aus dem Design-System (Navigation noch statisch: Jannegram, Projekte, Lebenslauf, Kontakt, Home), Kleinschreibung über `text-transform`, Fokus-Outline
- Theme ohne Flackern: Inline-Script im `<head>` setzt `.dark` aus `localStorage` oder `prefers-color-scheme`; der Footer-Umschalter ist ein Astro-Script, keine React-Island: Eine Island hätte React (66 kB gzip) auf jeder Seite geladen
- Prüfung: Die Shell entspricht der Seite „Home" des Design-Systems in allen vier Geräten und beiden Themes
- **Ergebnis:** Die Boxen aller Einträge in Navigation und Footer stimmen auf allen vier Geräten pixelgenau mit der lokal gerenderten Vorschau „Home" des Design-Systems überein (gemessen, nicht nur verglichen). Gefunden dabei: Browser vererben `text-transform` nicht an `<button>`; der Button übernimmt es wie `.jg-btn` ausdrücklich
- Boxen, die bewusst seitlich scrollen, tragen `data-scroll-x` (Navigation der Website, untere Leiste des Dashboards); das Overflow-Fixture in E1 lässt nur sie aus

**W3 – i18n-Routing**
- Astro-i18n: `de` ohne Präfix, `en` unter `/en`, kein `fallback`; der Sprachumschalter im Footer führt auf dieselbe Seite in der anderen Sprache
- `<html lang>`, `hreflang`-Alternates und Canonical im Layout von Anfang an
- Texte der Shell aus JSON-Dateien pro Sprache (`src/i18n/de.json`, `en.json`); die Typprüfung scheitert bei fehlenden Keys
- Slugs sind pro Sprache verschieden ([app.md](../app.md)), deshalb ordnet `src/i18n/routes.ts` die Pfade je Seite einander zu; statisch, bis Module und Collections ihre Slugs aus dem API liefern
- `WEBSITE_URL` kommt schon hier über `astro:env`, weil Canonical und `hreflang` absolute Adressen brauchen; `x-default` zeigt auf Deutsch
- Keine Weiterleitung nach Browser-Sprache: `/` ist immer Deutsch

**W4 – Server-Konfiguration und Public-Client**
- `astro:env`-Schema: `API_URL`, später `PUBLIC_API_KEY`, beide `context: "server"` und `access: "secret"`; nichts davon im Client-Bundle. `access: "public"` scheidet auch für `API_URL` aus: Astro schreibt solche Werte beim Build fest in den Server (Befund aus W3), ein Image liefe dann nicht in allen Umgebungen
- Fehlt eine Variable oder ist sie ungültig, startet der Server nicht. Ohne eigene Prüfung startet Astro und antwortet auf jede Seite mit 500 (Befund aus W3); auch `validateSecrets` prüft erst beim ersten Seitenaufruf. Deshalb prüft `server.ts` vor dem Start des Builds und eine kleine Integration vor dem Dev-Server, beide mit `src/config/environment.ts`
- hey-api generiert aus `apps/api/openapi/public.json` nach `src/lib/api/public/` (SDK, Typen und Fetch-Client, ohne TanStack Query und zod); Fehler werden zum `PublicApiError`, ein Aufruf wartet höchstens 5 Sekunden
- `build` läuft mit eindeutigen Testwerten und scheitert, wenn ein Wert irgendwo in `dist` oder ein Variablenname in `dist/client` steht (`scripts/build.ts`)

**W5 – Status, Health, Platzhalter**
- Platzhalter-Home mit der Aussage („janne göbel." …) aus dem Design-System, damit Shell und Typografie prüfbar sind; das Raster hält den Platz der Song-Karte schon frei, die Aussage liegt auf allen vier Geräten pixelgenau wie in der Vorschau. Das Alter steht fest im Text, bis das Modul Home (Phase 5) es liefert
- `/dev/status` (nur in der Entwicklung): Version des API über `GET /public/v1/status`, server-seitig gerendert
- `/dev/tokens` (nur in der Entwicklung): Farben, Schriftstile, Abstände und Ecken der Website-Tokens, direkt aus der `tokens.json`
- Die `/dev`-Routen trägt eine Integration nur im Dev-Server ein. Im Build fehlen sie ganz, ihre Adressen liefern dort Status 404
- `GET /health` als Astro-Endpoint für spätere Container-Checks; ohne Abfrage des API, damit dessen Ausfall die Website nicht neu startet
- Echte 404-Seite im Stil des Design-Systems (Status 404, nicht 200), je Sprache eine

### API-Client-Werkzeug (`tools/api-client`)

**G1 – Generator**
- Eigene `package.json` mit `@hey-api/openapi-ts` und TypeScript 6; zwei Konfigurationen (internal → Dashboard in D5, public → Website in W4, sobald es `apps/web` gibt)
- Nach dem Client schreibt ein Skript die Fehlercodes der Spec nach `error-codes.gen.ts` (getestet, Coverage 100 %)
- Wurzel-Skript `pnpm api:generate`: exportiert die Specs und generiert beide Clients
- Prüfung: `pnpm api:generate` erzeugt keine Änderungen auf einem sauberen Stand (das prüft auch die CI)

### E2E (`apps/e2e`, `E`)

**E1 – Playwright und Geräte-Projekte**
- Playwright mit den vier Projekten `iphone`, `ipad`, `macbook`, `4k` (Viewport, `isMobile` und `hasTouch` für iPhone und iPad, `deviceScaleFactor` 1 für schnelle Screenshots), Hell und Dunkel über `colorScheme` mit `forEachTheme` nur in visuellen Tests, damit Tests von Verhalten nicht achtmal laufen
- `infrastructure/compose.e2e.yml`: MongoDB-Replica-Set, Redis und Mailpit auf den E2E-Ports, ohne Volumes und ohne Zugangsdaten; die Daten liegen im Arbeitsspeicher
- `pnpm e2e` startet die Dienste frisch, baut, testet und räumt ab, auch nach Fehlern und Ctrl+C (`apps/e2e/scripts/run.ts`); Argumente gehen an Playwright
- `webServer` in der Playwright-Konfiguration startet API, Website und Dashboard gebaut (`build` + `start`) auf den E2E-Ports
- Gemeinsames Fixture `expectNoHorizontalOverflow(page)`: prüft `scrollWidth` des Dokuments, horizontal scrollende Elemente außerhalb der erlaubten Boxen und abgeschnittenen Text (übernommen aus der Prüfung der Design-Systeme); eigene Tests belegen, dass es jede Art von Fehler findet
- Helfer für die Mailpit-API (Nachrichten lesen, löschen), immer nach Empfänger, weil parallele Tests ein Postfach teilen; in Phase 1 für Magic Link und OTP

**E2 – Smoke-Test**
- Website: Home lädt in `de` und `en`, Sprach- und Theme-Umschalter funktionieren, die 404-Seite liefert Status 404, kein Überlauf
- Dashboard: Status-Seite zeigt MongoDB und Redis als erreichbar, kein Überlauf
- API: `/health` liefert 200
- Ein visueller Test pro Seite, Gerät und Theme: Inhalt sichtbar, kein Überlauf, keine Fehler in der Browser-Konsole. Eine neue Seite braucht nur eine Zeile in `tests/visual.spec.ts`
- Screenshots pro Gerät und Theme unter `test-results/screenshots/` und im Report, als CI-Artefakt in C2
- Prüfung: `pnpm e2e` läuft lokal in allen vier Projekten grün

### CI und Sicherheit (`C`)

**C1 – Workflow `check`**
- Bei Push auf `main` und `develop` und bei jedem PR: `pnpm install --frozen-lockfile`, `check:types`, `lint`, `format:check`, `test`, `api:generate` ohne Diff. Ein Fehler hält die übrigen Prüfungen nicht auf
- Redis als Service-Container; MongoDB bringen die Tests selbst mit (`mongodb-memory-server`, Binary gecacht)
- Node und pnpm aus `.nvmrc` bzw. `packageManager`; pnpm-Store gecacht
- Actions auf Commit-SHAs gepinnt, `permissions: contents: read`, das Token bleibt nicht im Checkout
- Ein Job namens `check`, damit Branch Protection genau diesen Namen verlangen kann

**C2 – Workflow `e2e`**
- Bei Push und PR: Compose-Dienste starten, Apps bauen, Playwright in allen vier Projekten (`pnpm e2e`, wie lokal), Report und Screenshots als Artefakt für 14 Tage, auch nach einem Fehler
- Ein Job namens `e2e` für Branch Protection; rote Tests erscheinen als Hinweis direkt im PR
- Workflows aus Forks laufen nur nach Freigabe (Repository-Einstellung, siehe unten)

**C3 – Dependabot, CodeQL, Meldeweg**
- `.github/dependabot.yml`: `npm` (pnpm-Workspace), `github-actions`, `docker-compose` (Images); wöchentlich gegen `develop`, gruppiert, mit 7 Tagen Wartezeit wie `minimumReleaseAge`; Sicherheitsupdates sofort, immer gegen `main`; Commit-Präfix `fix(deps)` bzw. `chore(deps)` für release-please
- CodeQL für JavaScript/TypeScript und Actions als Workflow: Das Default Setup prüft nur `main` und PRs dorthin, der Workflow auch `develop`
- Dependabot liest seine Konfiguration nur von `main`; es wird erst mit dem ersten Merge von `develop` aktiv
- Dependabot umgeht `minimumReleaseAge` bei Sicherheitsupdates selbst (Log des ersten Laufs). Offen: ob `pnpm install` in der CI eine so junge Version annimmt; wenn nicht, kommt das Paket in `minimumReleaseAgeExclude`
- Indirekte Dependencies, deren übergeordnetes Paket noch eine verwundbare Version verlangt, kann Dependabot nicht anheben; der Lauf endet dann mit `security_update_not_possible`. Dafür gibt es `overrides` in `pnpm-workspace.yaml`, begrenzt auf den verwundbaren Bereich
- `SECURITY.md`: unterstützte Version (nur die neueste), Meldeweg über GitHub Private Vulnerability Reporting, Reaktionszeit
- Prüfung: Ein Dependabot-PR durchläuft `check` und `e2e`

## Fertig, wenn

- [x] `pnpm check` läuft in allen Workspaces durch, lokal und in der CI
- [x] `pnpm services:up && pnpm dev` startet API, Dashboard und Website; die Dashboard-Status-Seite zeigt den Status über den generierten Client
- [x] Wird Redis gestoppt, färbt sich Redis auf der Status-Seite rot, ohne dass das API abstürzt
- [x] `/internal/docs` und `/public/docs` zeigen jeweils nur ihre eigenen Routen
- [x] Eine geänderte Route ohne neu exportierte Spec lässt den Contract-Test scheitern
- [x] Tokens, Schriften, Shell und Themes von Website und Dashboard entsprechen ihren Design-Systemen
- [x] Die Website liefert keine Server-Variablen und keinen API-Key im Client-Bundle aus
- [x] `pnpm e2e` läuft in allen vier Referenz-Geräten in Hell und Dunkel grün, ohne horizontalen Überlauf
- [x] CodeQL, Secret Scanning mit Push Protection und die Fork-Freigabe sind aktiv
- [x] Dependabot ist aktiv, und einer seiner PRs hat `check` und `e2e` durchlaufen (PRs #2 bis #4)
- [x] Jeder Slice wurde geprüft und auf `develop` committet; ein PR von `develop` nach `main` ist offen

## Stand der Voraussetzungen

- [x] Repo [`jannegoebel/jannegoebel.de`](https://github.com/jannegoebel/jannegoebel.de), öffentlich, ohne Wiki, Projects und Discussions; Branches werden nach dem Merge gelöscht
- [x] Secret Scanning und Push Protection an
- [x] Private Vulnerability Reporting an
- [x] Dependabot-Alerts und Sicherheitsupdates an
- [x] Workflows aus Forks brauchen eine Freigabe (`all_external_contributors`)
- [x] Workflow-Token standardmäßig nur lesend, Actions dürfen keine PRs freigeben
- [x] Lizenz: MIT für den Code, Inhalte vorbehalten
- [x] Branch Protection für `main` als Ruleset: nur per PR mit grünem `check` und `e2e`, kein Force-Push, kein Löschen, ohne Ausnahmen
- [x] `develop` lässt sich nicht löschen, sonst würde das automatische Aufräumen nach dem Merge es entfernen; direkte Pushes bleiben möglich
- [x] CodeQL als Workflow (C3)

Phase 0 braucht keine Zugangsdaten: weder Google noch Mail noch Storage.
