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
pnpm services:up
cp apps/api/environments/.env.example apps/api/environments/.env.development
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" >> apps/api/environments/.env.development
cp apps/dashboard/environments/.env.example apps/dashboard/environments/.env.development
cp apps/web/environments/.env.example apps/web/environments/.env.development
# Dasselbe Secret für API und Website: der Worker leert damit den Cache der Website
secret=$(openssl rand -base64 32)
echo "WEBSITE_PURGE_SECRET=$secret" >> apps/api/environments/.env.development
echo "WEBSITE_PURGE_SECRET=$secret" >> apps/web/environments/.env.development
# Der Key der Website für das Public-API, einmal ausgegeben
pnpm --filter api api-keys:create website
# … und als API_KEY= in apps/web/environments/.env.development eintragen
pnpm dev
```

Die Env-Dateien der Apps sind nie im Repo, nur ihre `.env.example`. Startet eine App nach einem Update nicht und nennt eine Variable, fehlt sie in deiner Datei; der Wert steht in der `.env.example`. Nur die Secrets und den API-Key erzeugst du selbst, wie oben; `BIRTH_DATE` der Website ist dort erfunden. `pnpm dev` startet API (http://127.0.0.1:4110) mit Worker, Dashboard (http://127.0.0.1:5110) und Website (http://127.0.0.1:4310). Solange es keinen Nutzer gibt, steht im Log des API bei jedem Start ein Setup-Code (`setup_open`); mit ihm richtest du im Dashboard das Konto ein.

## Lokale Dienste

`docker-compose.dev.yml` startet die Dienste für die Entwicklung, nur auf `127.0.0.1` erreichbar. Die Ports weichen von holzhacker ab, damit beide Projekte gleichzeitig laufen.

| Dienst                     | Adresse                                        |
| -------------------------- | ---------------------------------------------- |
| MongoDB 8, Replica Set rs0 | `127.0.0.1:27118` (Benutzer `root`, nur lokal) |
| Redis 8                    | `127.0.0.1:6480`                               |
| Mailpit SMTP               | `127.0.0.1:1126`                               |
| Mailpit-Postfach           | http://127.0.0.1:8126                          |

Die Apps laufen später auf `127.0.0.1`: API `4110`, Worker `4112`, Dashboard `5110`, Website `4310`.

## Skripte

| Skript                | Was es tut                                                           |
| --------------------- | -------------------------------------------------------------------- |
| `pnpm dev`            | Startet alle Apps parallel                                           |
| `pnpm build`          | Baut alle Workspaces                                                 |
| `pnpm check:types`    | Typprüfung in allen Workspaces                                       |
| `pnpm lint`           | oxlint über das ganze Repo                                           |
| `pnpm format`         | oxfmt über das ganze Repo; `format:check` prüft nur                  |
| `pnpm test`           | Tests aller Workspaces                                               |
| `pnpm check`          | Typen, Lint, Format und Tests; vor jedem Commit                      |
| `pnpm e2e`            | End-to-End-Tests in vier Geräten, siehe [apps/e2e](./apps/e2e/)      |
| `pnpm api:generate`   | Exportiert die OpenAPI-Specs und generiert die API-Clients daraus    |
| `pnpm services:up`    | Startet MongoDB, Redis und Mailpit und wartet, bis alle healthy sind |
| `pnpm services:down`  | Stoppt die Dienste, die Daten bleiben erhalten                       |
| `pnpm services:reset` | Stoppt die Dienste und löscht ihre Daten                             |

Neue Paketversionen installiert pnpm erst, wenn sie 7 Tage öffentlich sind (`minimumReleaseAge`).

## CI

| Workflow                                   | Was er tut                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| [`check`](./.github/workflows/check.yml)   | Typen, Lint, Format, Tests und aktuelle API-Clients, bei Push auf `main` und `develop` und bei jedem PR |
| [`e2e`](./.github/workflows/e2e.yml)       | End-to-End-Tests auf vier Geräten; Report und Screenshots liegen 14 Tage als Artefakt am Lauf           |
| [`codeql`](./.github/workflows/codeql.yml) | Statische Sicherheitsanalyse von Code und Workflows, zusätzlich jede Woche                              |

`main` nimmt Änderungen nur per PR mit grünem `check` und `e2e` an. Dependabot öffnet einmal pro Woche gesammelte PRs gegen `develop`, bei Sicherheitslücken sofort gegen `main`.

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

Der Code steht unter der [MIT-Lizenz](./LICENSE). Alle Inhalte (Texte, Bilder, Fotos, Logos, Lebenslauf- und Quizdaten) sind © Janne Göbel, alle Rechte vorbehalten. Ausgenommen ist die Textur der Erde in `apps/web/src/assets/earth`: NASA Earth Observatory.

Sicherheitslücken bitte nicht als Issue melden, siehe [SECURITY.md](./SECURITY.md).
