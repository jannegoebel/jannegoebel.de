# Implementierungsplan

Wie v2.1.0 gebaut wird. Die Domäne steht in [CONTEXT.md](./CONTEXT.md) und [app.md](./app.md); dieser Plan ergänzt nur die Reihenfolge und den Zuschnitt der Arbeit.

## Arbeitsweise

1. **Docs sind die Spec.** Weicht der Code ab, wird zuerst das Doc geändert.
2. **Glossar-Namen im Code**, so wie in [CONTEXT.md](./CONTEXT.md) definiert (`collections`, `pages`, `subpages`, `properties`, `blocks`).
3. **Vertikale Slices:** Eine Phase liefert API, Tests, OpenAPI, Dashboard, Website, DE/EN und E2E zusammen.
4. **Designs vor UI:** Die Claude-Design-Systeme für Website und Dashboard (Phase D) sind die Referenz. Neue Oberflächen werden darauf entworfen, bevor sie gebaut werden. API-Slices können parallel laufen.
5. **Eine Phase nach der anderen.** Jede Phase bekommt zu Beginn ein eigenes Doc in `phases/`.
6. **Git:** Gearbeitet wird auf `develop` in kleinen Slices, die du jeweils prüfst. Jede Phase endet mit einem PR nach `main`.
7. **Fertig heißt verifiziert:** `pnpm check` ist grün (Types, Lint, Format, Tests mit Coverage), die E2E-Flows sind grün, und alles wurde in beiden Sprachen, beiden Themes und in den vier [Referenz-Geräten](./app.md#referenz-geräte) geprüft (iPhone, iPad, MacBook, 4K).
8. **CI von Anfang an** auf GitHub-hosted Runnern.

## Phasen

### D – Design-Systeme ✅

Ergebnis: [jannegoebel.de website](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX) und [jannegoebel.de dashboard](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS); jeder Screen in den vier Referenz-Geräten und beiden Themes geprüft.


- **Website:** Ein Claude-Design-System, abgeleitet aus `personal-v2-web`: Farben, Typografie, Abstände, Radien, Hell- und Dunkel-Theme, bestehende Komponenten. Dazu die Darstellung der 9 Blocks, Übersicht und Unterseiten-Karten, Rechtstexte und Footer.
- **Dashboard:** Ein Claude-Design-System auf shadcn mit base-ui. Dazu die Muster für Seiteneditor (Block-Liste, Block-Formulare, Vorschau-Rahmen), Collection- und Navigationseinstellungen, Versionshistorie und Import-Vorschau.
- Ergebnis: Token-Werte für `packages/tokens` und die Dashboard-Theme-Variablen.

### 0 – Fundament

Details und Slices: [phases/0-foundation.md](./phases/0-foundation.md)


- Monorepo: pnpm-Workspace, `packages/config`, Node 26, TS 7, oxlint/oxfmt, `@oxc-node/core`
- **API:** Aus holzhacker übernommen: Env, Logging, Fehler/Envelope, Scopes, Access-Deklaration, OpenAPI und Scalar, Contract-Test, `buildTestApp`, Status- und Health-Routen, MongoDB und Redis
- **Dashboard:** Scaffold (Vite, React 19, shadcn/base-ui, TanStack, i18next, Themes), hey-api-Client, Runtime-Config, Status-Seite
- **Website:** Astro mit Node-Adapter, `packages/tokens`, Layout, i18n-Routing, Status-Seite über das Public-API
- `docker-compose.dev.yml` mit MongoDB als Replica Set, Redis und Mailpit
- **CI/Security:** PR-Workflow (check, E2E), Dependabot, CodeQL, Push Protection, `SECURITY.md`, Workflow-Freigabe für Forks. Das sind nur Prüfungen; gebaut, veröffentlicht oder deployt wird nichts
- **E2E:** Playwright mit `compose.e2e.yml` und je einem Projekt pro Referenz-Gerät (iPhone, iPad, MacBook, 4K), ein Smoke-Test über alle drei Apps; die Tests prüfen auch, dass nichts horizontal überläuft
- **Lokal statt Server:** Bis Phase 6 läuft alles lokal über `pnpm dev` und `docker-compose.dev.yml`; es gibt keinen Deploy

### 1 – Auth, Mail, Audit

Details und Slices: [phases/1-auth-mail-audit.md](./phases/1-auth-mail-audit.md)

- First-Setup (Setup-Code), Sign-in mit Username/E-Mail und Passwort, E-Mail-Verifizierung, Passwort vergessen/ändern
- Magic Link, Mail-OTP als zweiter Faktor (nur nach Passwort), Rate-Limits, `freshAge`
- Google verknüpfen und damit anmelden (DEV + PROD)
- Mail-Queue, react-email DE/EN mit Preview; `MailTransport` mit SMTP (Mailpit) und Graph
- Audit-Log, Alert-Queue, Alerts für Sign-in und Konto
- Dashboard: Sign-in-Seiten, Kontoseite (Passwort, MFA, Provider, Sprache, Sessions), Audit-Ansicht
- E2E: Setup, Passwort mit OTP und Magic Link über die Mailpit-API

### 2 – Uploads und Medien

Details und Slices: [phases/2-uploads-media.md](./phases/2-uploads-media.md)

- Presigned Uploads, sharp-Varianten im Worker, `attached`/`released`, Cleanup frühestens 7 Tage nach `released`
- Bild-Feld und Bild-Upload im Dashboard; Bild-Komponente mit `srcset` in `packages/blocks`

### 3 – Collections, Pages, Website-Rendering

Details und Slices: [phases/3-collections-pages.md](./phases/3-collections-pages.md)

- `packages/content`: `Localized<T>`, Prüfung der Vollständigkeit, Metadaten, Eigenschaften, Markdown-Pipeline (`upload:<id>` → URL)
- `packages/blocks`: Registry und die 9 Blocks (Schema und Renderer)
- API: `collections` (Singleton/Multiton, Eigenschaften, Listen-Einstellungen, Vorlagen), `pages` (Entwurf/veröffentlicht, Versionen), aufgelöste Page, Navigation, Preview-Token, Purge-Webhook, API-Keys für `/public/v1`
- Website:
  - Routen für Singleton, Übersicht und Unterseite
  - Navigation und Footer
  - SEO: Meta/OG, JSON-LD, `sitemap.xml`, `robots.txt`, `hreflang`, Canonical, 404
  - Draft-Modus
- Dashboard: Collection-Verwaltung, Navigationseinstellungen, Seiteneinstellungen (Metadaten, Eigenschaften); Blocks vorerst als einfache Formularliste

### 4 – Seiteneditor

Details und Slices: [phases/4-page-editor.md](./phases/4-page-editor.md)

- **Spike vorab:** Markdown-Editor mit CodeMirror 6, Bild per Drag-and-drop oder Paste
- Block-Editor mit dnd-kit, auch in Spalten hinein und heraus; die Formulare aus Phase 3 bleiben
- Live-Vorschau über iframe-Portal mit Umschaltern für die vier Referenz-Geräte und DE/EN, „Im Web ansehen"
- Autosave, Veröffentlichen/Verwerfen, Versionshistorie mit Vorschau und Wiederherstellen, Hinweise auf fehlende Übersetzungen
- Vorlagen anlegen und daraus Unterseiten erstellen
- E2E: Multiton anlegen → Unterseite aus Vorlage → Blocks bearbeiten → veröffentlichen → in der Website sichtbar → Version wiederherstellen

### 5 – Module

Details und Slices: [phases/5-modules.md](./phases/5-modules.md)

- **Vorab:** Detailplanung der Quiz-Steuerung im Stil einer Quizshow; Spike für den Globus auf dem iPhone
- Drei Teile mit je einem PR nach `main`: Inhalte, Jannegram und Quiz, Song of the Day
- Home, Lebenslauf, Kontakt (Kontaktmethoden mit Icon-Picker aus Simple Icons und Lucide), Profilbilder (Idee: das Logo im Sidebar-Kopf des Dashboards als zufälliges Bild aus der Sammlung statt des festen `avatar-mark-mono.png`)
- Rechtstexte mit Versionen und Stand-Datum; Entwurf der Datenschutzerklärung
- Jannegram: Photon-Suche, Globus als Island für Desktop und Smartphone
- Quiz: Fragen, CSV/JSON-Import und -Export, neue Steuerung
- Song of the Day: Connector-Keyring, Spotify-OAuth, Playlist-ID pro Jahr, Sync-Job, Reminder-Schedule mit Magic Link, Song-Karte

### 6 – Release, Infrastruktur, Go-live

- **Release-Pipeline:** release-please, Images nach GHCR mit SBOM, Trivy und Attestation
- **Infrastruktur:** `infrastructure/` mit Compose (API, Worker, Website, Dashboard, MongoDB, Redis) und Traefik, `deploy.sh` mit Forced Command, Environment `production`
- **Vorabumgebung `next.`** auf demselben Host, komplett getrennt von v2 (eigenes Compose-Projekt, eigene Datenbank, eigenes Redis, eigenes S3-Präfix):

  | Dienst | Hostname | Schutz |
  | --- | --- | --- |
  | Website | `next.jannegoebel.de` | Basic Auth, `X-Robots-Tag: noindex` |
  | Dashboard | `dashboard.next.jannegoebel.de` | Basic Auth, eigener Login |
  | API | `api.next.jannegoebel.de` | eigener Login bzw. API-Key (keine Basic Auth wegen der Cookie-Aufrufe) |

- Google-OAuth und Spotify mit Redirect-URIs für `next.` **und** die echten Domains
- Apple verknüpfen und damit anmelden (PROD; Developer-Account nötig)
- Security-Header, `security.txt`, Incident-Runbook
- Das Image von API und Worker braucht neben `dist` auch `assets` (Logo der Mails)
- Das Image der Website braucht neben `dist` auch `server.ts` und `src/config` (Prüfung der Umgebung vor dem Start)
- Das Image von API und Worker braucht die Quellen von `packages/content` und `packages/blocks` samt ihren Abhängigkeiten: Node lädt sie als TypeScript
- Der Server, der das Dashboard ausliefert, beantwortet `/dev/*` mit 404; heute zeigt die SPA dort nur die Not-found-Seite mit Status 200
- Backup (`mongodump` verschlüsselt, Aufbewahrung, Heartbeat), Restore-Runbook, **Probe-Restore**
- Uptime-Monitor; DNS: DKIM, DMARC, SPF; Entra-App für Graph
- Versand über das echte Postfach prüfen (Absendername, Logo, Header); „Gesendete Elemente" über eine Aufbewahrungsregel leeren
- `migrate-from-v2` mit Dry-Run, Lauf gegen eine Kopie auf `next.`, Prüfung
  - Jahreszahlen aus v2 werden Eigenschaften vom Typ `text` oder `date`, nicht `number`: Zahlen zeigt die Website mit Tausendertrennzeichen („2.026“)
- Cutover:
  - finale Migration
  - derselbe Stack bekommt in Traefik die echten Hostnamen (umrouten, kein neuer Deploy)
  - Redirects für alte URLs greifen
  - den v2-Stack nach etwa 2 Wochen abbauen
- Was danach mit `next.` passiert (entfernen oder als Staging behalten): offen
- Release **v2.1.0**

## Abhängigkeiten

```
D ──────────────▶ UI-Teile ab Phase 0
0 ─▶ 1 ─▶ 2 ─▶ 3 ─▶ 4 ─▶ 6
               └──▶ 5 ──┘
```

Phase 5 braucht Uploads (2), aber nicht den Seiteneditor (4), und kann parallel zu Phase 4 laufen.

## Offene Punkte

| Punkt | Wann |
| --- | --- |
| CodeMirror 6 im Markdown-Feld, Abnahme auf dem iPhone (Spike) | Beginn Phase 4 |
| Inhalte, auch die Texte von Impressum und Datenschutzerklärung | Phase 6, vor dem Cutover |
| Apple Developer Program (99 $/Jahr) | vor Phase 6 |
| `next.` nach dem Cutover entfernen oder als Staging behalten | Phase 6 |

## Von dir benötigt

- **Vor Phase 0:** erledigt (Repo `jannegoebel/jannegoebel.de`, Einstellungen, Lizenz MIT)
- **Phase 1:** Google-OAuth-Client für DEV (lokal)
- **Phase 5:** Spotify-App mit lokaler Redirect-URI (Premium-Konto, nur eine Client-ID pro Entwickler)
- **Phase 6:**
  - Inhalte pflegen, Impressum und Datenschutzerklärung prüfen und vor dem Cutover veröffentlichen
  - SSH-Deploy-User auf dem Hetzner-Host
  - DNS-Einträge für `next.`
  - Google-OAuth-Client für PROD
  - Redirect-URIs für Google und Spotify auf `next.` und den echten Domains
  - Entra-App-Registrierung
  - DNS-Änderungen bei IONOS
  - Apple-Developer-Account
  - Konten für den Uptime-Monitor und healthchecks.io
