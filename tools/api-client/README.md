# @jg/api-client

Generiert die API-Clients von Dashboard und Website aus den OpenAPI-Specs in `apps/api/openapi/`. hey-api nutzt die JavaScript-API von TypeScript, die TypeScript 7 noch nicht hat; deshalb läuft es hier mit eigenem TypeScript 6.

```sh
pnpm api:generate   # an der Wurzel: Specs exportieren, dann alle Clients generieren
```

| Spec            | Ziel                                   | Plugins                                       |
| --------------- | -------------------------------------- | --------------------------------------------- |
| `internal.json` | `apps/dashboard/src/lib/api/internal/` | Typen, SDK, Fetch-Client, zod, TanStack Query |
| `public.json`   | `apps/web/src/lib/api/public/` (ab W4) | Typen, SDK                                    |

Die Ausgabe wird committet und ist von Lint und Format ausgenommen. Nach jeder Änderung an einer Route `pnpm api:generate` ausführen; der Contract-Test des API scheitert, solange die Specs veraltet sind.

Neben den Client schreibt `scripts/error-codes.ts` die Datei `error-codes.gen.ts`: alle Fehlercodes, die die Spec in einem Error-Envelope deklariert. Das Dashboard prüft damit beim Typecheck, dass jeder Code übersetzt ist.

| Skript        | Was es tut                                   |
| ------------- | -------------------------------------------- |
| `generate`    | Alle Clients aus den vorhandenen Specs       |
| `check:types` | Typprüfung mit TypeScript 6                  |
| `test`        | Tests des Fehlercode-Skripts, Coverage 100 % |
