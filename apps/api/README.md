# api

Fastify-API für Website und Dashboard. Konzept, Glossar und Plan stehen in [`docs/`](../../docs/).

## Konfiguration

Das API liest seine Konfiguration beim Start aus der Umgebung; `dev` lädt dazu `environments/.env.development`. Vorlage mit den Entwicklungswerten:

```sh
cp environments/.env.example environments/.env.development
```

Fehlt die Datei, bricht `dev` sofort ab. Ist eine Variable ungültig, beendet sich das API mit einer Liste aller Probleme; die Liste nennt Variable und Regel, nie den Wert. Variablen und Regeln stehen in `src/config/environment.ts`. Variablen aus der Shell haben Vorrang vor der Datei.

## Tests

tap 21 führt TypeScript über den Loader `@oxc-node/core` aus; das TypeScript-Plugin von tap ist abgeschaltet, damit die Tests mit TypeScript 7 laufen. Die Coverage muss bei 100 % liegen, sonst scheitert `pnpm test`. `prepare` führt `tap build` aus, damit schon der erste Lauf nach `pnpm install` die richtige Plugin-Liste nutzt.

## Skripte

Aufruf aus dem Repo mit `pnpm --filter api <skript>`.

| Skript                   | Was es tut                                                |
| ------------------------ | --------------------------------------------------------- |
| `dev`                    | Startet `src/server.ts` mit dem oxc-Loader im Watch-Modus |
| `build`                  | Kompiliert `src` nach `dist`                              |
| `start`                  | Startet den Build                                         |
| `check:types`            | Typprüfung von `src` und `test`                           |
| `lint`                   | oxlint mit der Konfiguration an der Wurzel                |
| `format`, `format:check` | oxfmt, schreibend oder prüfend                            |
| `test`                   | tap mit erzwungener Coverage                              |
| `check`                  | Typen, Lint, Format und Tests                             |
