# api

Fastify-API für Website und Dashboard. Konzept, Glossar und Plan stehen in [`docs/`](../../docs/).

## Start

Das API läuft auf http://127.0.0.1:4110 und braucht MongoDB und Redis aus `docker-compose.dev.yml` (`pnpm services:up` an der Wurzel). Es startet nicht, wenn MongoDB oder Redis fehlen oder MongoDB kein Replica Set ist; ein fehlgeschlagener Start schließt, was schon verbunden war, und endet mit Code 1. Fällt Redis später aus, loggt das API das einmal und läuft weiter. `SIGTERM` und `SIGINT` beenden es nach höchstens 10 Sekunden.

| Adresse                             | Inhalt                                                |
| ----------------------------------- | ----------------------------------------------------- |
| http://127.0.0.1:4110/internal/docs | API-Referenz für das Dashboard (Scalar)               |
| http://127.0.0.1:4110/public/docs   | API-Referenz für die Website und andere Consumer      |
| http://127.0.0.1:4110/health        | 503, solange MongoDB oder Redis fehlen; nicht geloggt |

Jede Route in `/internal/v1` und `/public/v1` muss `config.access` setzen (`anonymous`, `user` oder `consumer`), sonst startet das API nicht. Die OpenAPI-Dokumente zeigen den Wert als `x-access`. Ihr `info.version` ist die Vertragsversion `1`, nicht die Plattform-Version, damit ein Release die committeten Dokumente nicht veralten lässt. Die Plattform-Version und den Commit meldet `/internal/v1/status`.

## Konfiguration

Das API liest seine Konfiguration beim Start aus der Umgebung; `dev` lädt dazu `environments/.env.development`. Vorlage mit den Entwicklungswerten:

```sh
cp environments/.env.example environments/.env.development
```

Fehlt die Datei, bricht `dev` sofort ab. Ist eine Variable ungültig, beendet sich das API mit einer Liste aller Probleme; die Liste nennt Variable und Regel, nie den Wert. Variablen und Regeln stehen in `src/config/environment.ts`. Variablen aus der Shell haben Vorrang vor der Datei.

## Tests

tap 21 führt TypeScript über den Loader `@oxc-node/core` aus; das TypeScript-Plugin von tap ist abgeschaltet, damit die Tests mit TypeScript 7 laufen. Die Coverage muss bei 100 % liegen, sonst scheitert `pnpm test`. `prepare` führt `tap build` aus, damit schon der erste Lauf nach `pnpm install` die richtige Plugin-Liste nutzt.

MongoDB läuft in den Tests im Speicher (`mongodb-memory-server`, lädt das Binary beim ersten Lauf). Redis kommt aus der Compose-Datei; eine andere Instanz setzt `TEST_REDIS_URL`.

`buildTestApp(t)` in `test/helpers/app.ts` baut die echte App mit eigener Datenbank und eigenem Redis-Präfix; beides wird nach dem Test entfernt. `test/contract.test.ts` prüft jede dokumentierte Route (`operationId`, Tag, Summary, `x-access`, benannte Schemas, Envelope, deklarierte Fehlercodes), dass das Public-Dokument keine internen Schemas und keine Felder für Secrets enthält und dass `openapi/` aktuell ist.

## Skripte

Aufruf aus dem Repo mit `pnpm --filter api <skript>`.

| Skript                   | Was es tut                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `dev`                    | Startet `src/server.ts` mit dem oxc-Loader im Watch-Modus                                                                    |
| `build`                  | Kompiliert `src` nach `dist`                                                                                                 |
| `start`                  | Startet den Build                                                                                                            |
| `check:types`            | Typprüfung von `src` und `test`                                                                                              |
| `lint`                   | oxlint mit der Konfiguration an der Wurzel                                                                                   |
| `format`, `format:check` | oxfmt, schreibend oder prüfend                                                                                               |
| `test`                   | tap mit erzwungener Coverage                                                                                                 |
| `openapi:export`         | Schreibt `openapi/internal.json` und `openapi/public.json`; nach jeder Änderung an einer Route ausführen und beide committen |
| `check`                  | Typen, Lint, Format und Tests                                                                                                |
