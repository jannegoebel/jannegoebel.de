# jannegoebel.de

Persönliche Website und Dashboard von Janne Göbel: Personal v2.1, der Nachfolger von personal-v2.

Ein Monorepo aus einem Fastify-API, einem privaten Vite-React-Dashboard und einer öffentlichen Astro-Website. Konzept, Glossar, Entscheidungen und Plan stehen in [`docs/`](./docs/):

| Dokument                        | Inhalt                        |
| ------------------------------- | ----------------------------- |
| [app.md](./docs/app.md)         | Architektur und Anforderungen |
| [CONTEXT.md](./docs/CONTEXT.md) | Glossar                       |
| [adr/](./docs/adr/)             | Architekturentscheidungen     |
| [plan.md](./docs/plan.md)       | Phasen                        |
| [phases/](./docs/phases/)       | Slices der aktuellen Phase    |

## Voraussetzungen

- Node 26 (`nvm use` liest `.nvmrc`)
- pnpm 12 (`corepack enable` oder `npm i -g pnpm`)
- Docker, für MongoDB, Redis und Mailpit in der Entwicklung

## Erster Start

```sh
pnpm install
```

Weitere Schritte (Dienste, Env-Dateien, `pnpm dev`) kommen mit den folgenden Slices von Phase 0.

## Skripte

| Skript             | Was es tut                                          |
| ------------------ | --------------------------------------------------- |
| `pnpm dev`         | Startet alle Apps parallel                          |
| `pnpm build`       | Baut alle Workspaces                                |
| `pnpm check:types` | Typprüfung in allen Workspaces                      |
| `pnpm lint`        | oxlint über das ganze Repo                          |
| `pnpm format`      | oxfmt über das ganze Repo; `format:check` prüft nur |
| `pnpm test`        | Tests aller Workspaces                              |
| `pnpm check`       | Typen, Lint, Format und Tests; vor jedem Commit     |

Neue Paketversionen installiert pnpm erst, wenn sie 7 Tage öffentlich sind (`minimumReleaseAge`).

## Struktur

| Ordner           | Inhalt                                     |
| ---------------- | ------------------------------------------ |
| `apps/api`       | Fastify-API                                |
| `apps/dashboard` | Vite-React-Dashboard                       |
| `apps/web`       | Astro-Website                              |
| `apps/e2e`       | Playwright-Tests                           |
| `packages/`      | Gemeinsame Konfiguration und Design-Tokens |
| `tools/`         | Generatoren, z. B. für die API-Clients     |
| `docs/`          | Konzept und Plan                           |

## Lizenz

Der Code steht unter der [MIT-Lizenz](./LICENSE). Alle Inhalte (Texte, Bilder, Fotos, Logos, Lebenslauf- und Quizdaten) sind © Janne Göbel, alle Rechte vorbehalten.

Sicherheitslücken bitte nicht als Issue melden, sondern über [Private Vulnerability Reporting](https://github.com/jannegoebel/jannegoebel.de/security/advisories/new).
