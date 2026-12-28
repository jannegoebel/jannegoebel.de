# web

Die öffentliche Website von jannegoebel.de: Astro 7 mit server-seitigem Rendering über `@astrojs/node` (Modus `standalone`), React für Islands und Tailwind 4 über Vite. Konzept und Plan stehen in [`docs/`](../../docs/), das Aussehen im [Website-Design-System](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX).

Der Dev-Server läuft auf http://127.0.0.1:4310. `start` startet den Build mit Host und Port aus `astro.config.ts`; `PORT` und `HOST` überschreiben sie, z. B. für E2E auf 4311. Astros Telemetrie ist in allen Skripten abgeschaltet.

## Shell und Themes

`src/layouts/Layout.astro` ist die App-Shell aus dem Design-System: genau so hoch wie der Viewport, Navigation oben, Footer unten, nur `main` scrollt. Die Werte kommen aus `@jg/tokens` (Variablen, Tailwind-Theme, IBM Plex Mono); `src/lib/button.ts` ist der Button des Design-Systems als Tailwind-Klassen. Die Shell ist kleingeschrieben (`text-transform` auf `body`); Inhalte setzen `normal-case`.

Ein Inline-Script im `<head>` setzt `.dark` vor dem ersten Zeichnen: die gespeicherte Wahl, sonst die des Systems, der es folgt, bis eine Wahl getroffen ist. Der Umschalter im Footer (`ThemeToggle.astro`) rendert beide Varianten, CSS zeigt die passende, deshalb muss der Server das Theme nicht kennen. Er ist ein kleines Astro-Script und keine React-Island, weil eine Island React (66 kB gzip) auf jeder Seite laden würde. React kommt erst mit Islands, die es brauchen. Boxen, die bewusst seitlich scrollen (die Navigation), tragen `data-scroll-x`; die Überlauf-Prüfung lässt nur sie aus.

## Sprachen

Deutsch liegt ohne Präfix, Englisch unter `/en`. Einen Fallback gibt es nicht: Fehlt eine Seite in einer Sprache, ist sie dort ein 404. Slugs sind übersetzt (`/lebenslauf`, `/en/resume`); `src/i18n/routes.ts` ordnet die Pfade einer Seite einander zu. Daraus entstehen Navigation, Sprachumschalter, Canonical und `hreflang`. Eine Seite nennt dem Layout ihren Schlüssel (`<Layout page="home">`); ohne Schlüssel entfallen die Links, und der Umschalter führt auf die Startseite.

Der Inhalt einer Seite steht in `src/views/`, je Sprache gibt es unter `src/pages/` nur eine dünne Datei. Die Texte der Shell stehen in `src/i18n/de.json` und `en.json`; fehlt ein Key in einer Sprache, scheitert die Typprüfung.

## Konfiguration

| Variable               | Inhalt                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `API_URL`              | Das API, nur vom Server der Website aufgerufen                                       |
| `WEBSITE_URL`          | Eigene Adresse der Website, für Canonical und `hreflang`                             |
| `API_KEY`              | Key der Website für das Public-API                                                   |
| `WEBSITE_PURGE_SECRET` | Prüft den Aufruf, der den Cache leert; dasselbe wie beim API                         |
| `BIRTH_DATE`           | Geburtstag als `2000-12-31`, für das Alter auf Home. Persönlich, deshalb nie im Repo |

`src/config/environment.ts` enthält die Liste der Variablen und ihre Prüfung. `dev` liest `environments/.env.development` (Vorlage: `.env.example`), der gebaute Server seine Prozess-Umgebung. Fehlt ein Wert oder ist er ungültig, startet keiner von beiden; ohne diese Prüfung würde Astro starten und jede Seite mit 500 beantworten.

```sh
API_URL=http://127.0.0.1:4110 WEBSITE_URL=http://127.0.0.1:4310 BIRTH_DATE=2000-01-01 \
  API_KEY=… WEBSITE_PURGE_SECRET=… pnpm --filter web start
```

Im Schema steht `access: "secret"`, weil Astro Werte mit `"public"` beim Build fest hineinschreibt. `build` belegt, dass das nicht passiert: `scripts/build.ts` baut mit eindeutigen Testwerten und scheitert, wenn einer davon in `dist` oder ein Variablenname in `dist/client` auftaucht.

## API-Client

`src/lib/api/public/` ist aus `apps/api/openapi/public.json` generiert (`pnpm api:generate` an der Wurzel) und wird nicht von Hand geändert. Seiten importieren nur `src/lib/api/client.ts`:

```ts
import { dataOf, getStatus } from "../lib/api/client.ts";

const { version } = await dataOf(getStatus({ throwOnError: true }));
```

`dataOf` packt den Envelope aus. Jeder Fehler ist ein `PublicApiError` mit `code`, `status` und `requestId`; antwortet das API nicht innerhalb von 5 Sekunden, lautet der Code `network_error`.

## Module

`resolve` sagt nur, dass ein Pfad zu einem Modul gehört; seinen Inhalt holt `src/lib/api/modules.ts` durch denselben Cache. Welche Module die Website zeigt, steht in `MODULE_VIEWS` (`src/lib/modules.ts`); jedes andere ist ein 404 und fehlt in Sitemap und Footer.

- **Home:** Das Alter kommt bei jedem Aufruf aus `BIRTH_DATE`, in Berliner Zeit (`src/lib/age.ts`).
- **Lebenslauf:** Im HTML steht die Liste aller Stationen. Auf dem Bildschirm und mit JavaScript macht die Tailwind-Variante `axes` (`global.css`) daraus zwei Achsen; `src/scripts/resume.ts` wählt eine Station aus. Beginn, Länge und Spur jedes Balkens rechnet `src/lib/resume.ts` auf dem Server aus.
- **Kontakt:** Der Server wählt bei jedem Aufruf eins der Profilbilder. Nur `https:`-Links tragen `rel="me"` und stehen als `sameAs` im JSON-LD.
- **Impressum und Datenschutz:** Die letzte veröffentlichte Version, gerendert mit `LegalView` aus `@jg/blocks` wie in der Vorschau des Dashboards. Vor der ersten Version gibt es weder Seite noch Link im Footer.

Beim Drucken fallen auf jeder Seite Navigation und Footer weg, und der Inhalt ist so lang, wie er ist.

## Besondere Seiten

- **404:** Je Sprache eine Seite im Layout (`src/pages/404.astro`, `src/pages/en/404.astro`), mit Status 404.
- **`/health`:** Antwortet mit 200, solange der Server läuft. Die Route fragt das API bewusst nicht ab: Dessen Ausfall soll die Website nicht neu starten.
- **`/dev/globe`:** Jannegram mit bekannten Orten statt der Landmarks, siehe unten. Wie `/dev/image` in jedem Build, antwortet aber ohne `DEV_ROUTES=true` mit 404.
- **`/dev/status` und `/dev/tokens`:** Nur im Dev-Server. Eine Integration in `astro.config.ts` trägt die Routen dort ein; im Build gibt es sie nicht, ihre Adressen sind echte 404. `status` ruft das API vom Server aus auf, `tokens` zeigt alle Werte aus der `tokens.json` des Design-Systems.

## Globus

`src/components/globe/Jannegram.tsx` ist die Island mit Liste, Popup und Adresse. `Globe.tsx` lädt danach `scene.ts`, das mit three.js zeichnet; `gestures.ts` übersetzt Finger, Maus und Trackpad, `markers.ts` legt die Marker als HTML über den Canvas. Was sich ohne Browser rechnen lässt (Kamera, Schwung, Gruppen), steht in `src/lib/globe/` und ist dort getestet. Gezeichnet wird nur, solange sich etwas bewegt und der Globus zu sehen ist. Ohne WebGL oder JavaScript ist die Liste die Seite (Variante `globe` in `src/styles/global.css`).

Die Textur in `src/assets/earth/` ist [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) vom Dezember 2004 (`world.200412.3x5400x2700.jpg`), mit sharp auf 2048 und 4096 Pixel verkleinert und als WebP mit Qualität 75 gespeichert. Wer sie zeigt, nennt „NASA Earth Observatory“.

Auf einem echten iPhone im selben WLAN, neben einem laufenden `pnpm dev` (Astro erlaubt nur einen Dev-Server, deshalb der Build):

```sh
cd apps/web && pnpm build
HOST=0.0.0.0 PORT=4320 DEV_ROUTES=true node --env-file=environments/.env.development server.ts
# auf dem iPhone: http://<IP des Macs>:4320/dev/globe, die IP zeigt: ipconfig getifaddr en0
```

## Quiz

`src/components/quiz/Quiz.tsx` ist die Island. Die Regeln stehen in `@jg/content/quiz`, die Zeiten der Show und die Ansagen für Screenreader in `src/lib/quiz.ts`. `src/views/Quiz.astro` zieht die erste Runde auf dem Server, jede weitere holt `/quiz/round?lang=&avoid=` ohne Cache; die Fragen selbst kommen beide Male aus dem Cache des API-Clients. Mit weniger als 15 Fragen gibt es kein Spiel, sondern den Text für leere Seiten.

Die Funken aus v2 rechnet `src/lib/quiz-rain.ts`, `Sparks.tsx` zeichnet sie auf einen 2D-Canvas. Mit `prefers-reduced-motion` fehlen sie.

Das Logo liegt je Sprache in drei Breiten in `src/assets/quiz/`, weil das Wortspiel im Bild steht.

## TypeScript

`astro check` braucht die JavaScript-API von TypeScript und verweigert TypeScript 7 („does not currently support TypeScript 7.0“). `apps/web` hat deshalb TypeScript 6 als eigene Dev-Dependency, der Rest des Repos TypeScript 7. Der Weg zurück ist `@astrojs/ts-content-mapper`, mit dem `tsc` ab TypeScript 7.1 `.astro`-Dateien selbst prüft; er ist noch experimentell und braucht `--runExternalCode` (Stand Dezember 2026).

`astro check` prüft `.astro`- und `.tsx`-Dateien, auch die Props von Islands.

## Lint und Format

oxlint prüft das Frontmatter der `.astro`-Dateien. oxfmt kann `.astro` noch nicht formatieren; die Dateien bleiben deshalb von Hand formatiert und so dünn wie möglich, Logik gehört in `.ts`-Dateien.

## Skripte

Aufruf aus dem Repo mit `pnpm --filter web <skript>`.

| Skript                   | Was es tut                                           |
| ------------------------ | ---------------------------------------------------- |
| `dev`                    | Astro-Dev-Server                                     |
| `build`                  | Typprüfung und Build nach `dist` (Server und Client) |
| `start`                  | Startet den Build mit dem Node-Server                |
| `check:types`            | `astro check` mit TypeScript 6                       |
| `test`                   | Tests der Pfad-Zuordnung, Coverage 100 %             |
| `lint`                   | oxlint mit der Konfiguration an der Wurzel           |
| `format`, `format:check` | oxfmt, schreibend oder prüfend (ohne `.astro`)       |
| `check`                  | Typen, Lint, Format und Tests                        |
