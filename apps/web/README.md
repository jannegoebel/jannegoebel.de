# web

Die öffentliche Website von jannegoebel.de: Astro 7 mit server-seitigem Rendering über `@astrojs/node` (Modus `standalone`), React für Islands und Tailwind 4 über Vite. Konzept und Plan stehen in [`docs/`](../../docs/), das Aussehen im [Website-Design-System](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX).

Der Dev-Server läuft auf http://127.0.0.1:4310. `start` startet den Build mit Host und Port aus `astro.config.ts`; `PORT` und `HOST` überschreiben sie, z. B. für E2E auf 4311. Astros Telemetrie ist in allen Skripten abgeschaltet.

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
| `lint`                   | oxlint mit der Konfiguration an der Wurzel           |
| `format`, `format:check` | oxfmt, schreibend oder prüfend (ohne `.astro`)       |
| `check`                  | Typen, Lint und Format                               |
