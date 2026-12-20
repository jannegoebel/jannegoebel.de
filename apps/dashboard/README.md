# dashboard

Das private Dashboard von jannegoebel.de: Vite 8, React 19 mit React Compiler, TypeScript 7. Konzept und Plan stehen in [`docs/`](../../docs/), das Aussehen im [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS).

Der Dev-Server läuft auf http://127.0.0.1:5110, auf demselben Host wie das API, damit dessen Session-Cookie ab Phase 1 funktioniert. Suchmaschinen sind ausgesperrt (`robots.txt` und `noindex`).

## Skripte

Aufruf aus dem Repo mit `pnpm --filter dashboard <skript>`.

| Skript                   | Was es tut                                   |
| ------------------------ | -------------------------------------------- |
| `dev`                    | Vite-Dev-Server                              |
| `build`                  | Typprüfung und Produktions-Build nach `dist` |
| `preview`                | Liefert den Build auf demselben Port aus     |
| `check:types`            | Typprüfung von `src` und `vite.config.ts`    |
| `lint`                   | oxlint mit der Konfiguration an der Wurzel   |
| `format`, `format:check` | oxfmt, schreibend oder prüfend               |
| `check`                  | Typen, Lint und Format                       |
