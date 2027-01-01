# Personal v2.1 – Architektur

Begriffe in **fett** sind in [CONTEXT.md](./CONTEXT.md) definiert. Die Bauphasen stehen in [plan.md](./plan.md), schwer umkehrbare Entscheidungen in [adr/](./adr/), der Ausgangsstand in [analyse.md](./analyse.md).

## Motivation

- Personal v2.1 ist das **reine Replacement** von [personal-v2](../../personal-v2/) ([ADR 0001](./adr/0001-ein-nutzer-reines-replacement.md)): dieselben Keyfeatures, ergänzt um die Upgrades aus [Anforderungen](#anforderungen)
- Die App ist eine Fullstack-TypeScript-Anwendung aus einem Fastify-Backend mit MongoDB, einem privaten Vite-React-Dashboard und einer öffentlichen, SEO-optimierten Website
- Es gibt einen einzigen Nutzer (Janne) und keine Mandantenfähigkeit
- Gute Muster aus [holzhacker](../../holzhacker/) werden übernommen: Logging, Auth, Jobs, Mail, Uploads, Connectors, Tests und Docs als Spec

## Scope v2.1.0

**Enthalten:**

- Modul-Tabs: **Home**, **Lebenslauf**, **Jannegram**, **Quiz** (versteckt)
- Weitere Module: **Kontakt** (eigene Seite, immer im Footer verlinkt), **Profilbilder**, **Rechtstexte**, **Song of the Day** (Karte auf Home, keine eigene Seite)
- **Collections** mit **Pages** aus **Blocks**; „Projekte" wird die erste **Multiton**-Collection

**Später:**

| Thema | Wann |
| --- | --- |
| Date-Anfrage (ggf. mit nativen Mobile-Apps) | v2.2.0 |
| Embeds (YouTube, Spotify, Karten) | eigener Release |
| Passkeys | eigener Release |
| geplante Veröffentlichung | – |
| Redesign der Website | eigener Release |
| Block „Unterseiten-Liste" außerhalb der Übersicht | – |

## Anforderungen

Der ursprüngliche Anforderungskatalog und wo er umgesetzt wird:

| Anforderung | Umsetzung |
| --- | --- |
| SEO-optimierte Website | Astro mit SSR ([ADR 0003](./adr/0003-astro.md)), siehe [Website](#website) |
| Sicherheitskonzept, CRA-orientiert | [Sicherheit](#sicherheit) |
| SBOM, Dependabot | [Sicherheit](#sicherheit), [Releases](#releases-und-deployment) |
| Security- und Incident-Alerting per Mail | [Logging, Audit, Alerting](#logging-audit-alerting) |
| Releases | [Releases](#releases-und-deployment) |
| Backend Unit- und Integration-Tests, E2E mit Playwright | [Tests](#tests) |
| Mailing über `info@jannegoebel.de`, möglichst kostengünstig | [Mail](#mail) ([ADR 0006](./adr/0006-mail-ueber-microsoft-graph.md)) |
| Redis-Jobs | BullMQ, siehe [API](#api) |
| Verbessertes Logging | [Logging, Audit, Alerting](#logging-audit-alerting) |
| Erweitertes Auth-Konzept | [Authentifizierung](#authentifizierung) |
| Verbessertes Headless-CMS | [Collections und Pages](#collections-und-pages) |
| Spotify-Fix (Song löschen) | [Module](#module), Befund 1 in [analyse.md](./analyse.md) |

## Oberflächen

| App | Domain | Zweck |
| --- | --- | --- |
| **Website** | `jannegoebel.de` | Öffentlich, SSR, DE ohne Präfix und EN unter `/en` |
| **Dashboard** | `dashboard.jannegoebel.de` | Privat, Vite React SPA |
| **API** | `api.jannegoebel.de` | `/internal/v1` (Session, Dashboard) und `/public/v1` (API-Key, Website) |

## Repository

Ein öffentliches Monorepo mit pnpm-Workspaces ([ADR 0002](./adr/0002-monorepo-gemeinsame-blocks.md), [ADR 0007](./adr/0007-oeffentliches-repo-ssh-deploy.md)), [`jannegoebel/jannegoebel.de`](https://github.com/jannegoebel/jannegoebel.de), Code unter MIT, Inhalte vorbehalten:

```
apps/
  api/          Fastify, Worker, Skripte (Migration, Rekey, OpenAPI-Export)
  dashboard/    Vite React SPA
  web/          Astro SSR + React Islands
  e2e/          Playwright
packages/
  tokens/       Design-Tokens der Website (CSS-Variablen), genutzt von web, blocks und Dashboard-Vorschau
  blocks/       Block-Registry: zod-Schema, Auflösung, React-Renderer
  content/      Localized<T>, Seiten-Metadaten, Eigenschaften, Markdown-Pipeline
  config/       tsconfig, oxlint, oxfmt
infrastructure/ Compose (prod, e2e), Traefik, Backup, Deploy-Skript
docs/
```

## Collections und Pages

Navigation und Inhalte ([ADR 0004](./adr/0004-collections-singleton-multiton.md)):

| Art | Definiert | Inhalt |
| --- | --- | --- |
| **Modul-Tab** | im Code | Eigene Logik; Pflege über eigene Formulare im Dashboard |
| **Singleton** | im Dashboard | Genau eine **Page**; der Tab öffnet sie direkt |
| **Multiton** | im Dashboard | **Übersicht** mit fester Struktur plus beliebig viele **Unterseiten** |

### Collection

- Key, Label (`Localized`), Slug (`Localized`), Typ `singleton` oder `multiton`, Sichtbarkeit
- Multiton zusätzlich:
  - **Beschreibung** (`Localized`, Markdown) für das Intro der Übersicht
  - **Eigenschaften** (siehe unten)
  - Listen-Einstellungen: Sortierung (manuell, Datum, Eigenschaft), Eigenschaften auf den Karten, optionaler Filter
  - **Vorlagen**
- Die **Übersicht** hat eine feste Struktur: Intro, darunter die Liste der Unterseiten. Die Liste lässt sich nicht entfernen, alles Weitere ist statisch in der Website.
- Eine neue Collection wird ans Ende der Navigation gehängt und ist zunächst ausgeblendet.
- Eine Collection mit Pages wird nicht gelöscht, solange sie Pages hat; vorher müssen die Pages entfernt werden.

### Eigenschaften

Schlanke, typisierte Zusatzfelder pro Multiton-Collection:

- Typen: Text, Auswahl (mit Optionen, jede mit einer Signalfarbe für den Status-Punkt), Datum, URL, Zahl, Ja/Nein, Bild
- Text und Auswahl-Labels können `übersetzbar` sein
- Gepflegt werden sie in den Seiteneinstellungen jeder Unterseite
- Sie erscheinen wahlweise auf den Übersichtskarten und über den Block **Eigenschaft** in der Page
- Eine Bild-Eigenschaft kann das **Kartenbild** der Collection sein: Kacheln und Streifen zeigen es (ohne Wert das Titelbild), der Kopf der Unterseite zeigt es als Logo. Ohne Auswahl ist es die erste Bild-Eigenschaft. Ein Status im Kopf der Unterseite verlinkt die erste URL-Eigenschaft, auch wenn sie nicht auf Karten steht. Im Block **Eigenschaft** gibt es Bilder nicht; dafür ist der Block **Bild** da

### Page

- **Standard-Metadaten:** Titel, Slug (beide lokalisiert), Teaser, Titelbild, Veröffentlichungsdatum, Sortierung, SEO-Titel, SEO-Beschreibung, OG-Bild
- **Blocks:** eine frei bearbeitbare Liste
- **Vorlagen** sind Kopiervorlagen: Eine neue Unterseite startet mit dem Block-Layout der Vorlage und ist danach unabhängig
- **Entwurf und veröffentlichter Stand:**
  - Der Entwurf wird automatisch gespeichert (debounced)
  - „Veröffentlichen" kopiert den Entwurf in den veröffentlichten Stand und legt einen Snapshot an
  - „Verwerfen" setzt den Entwurf auf den veröffentlichten Stand zurück
  - „Veröffentlichung zurücknehmen" (nur Unterseiten) entfernt den veröffentlichten Stand; Entwurf und Versionen bleiben, die Website antwortet 404. Ein Singleton nimmt man über die Sichtbarkeit seiner Collection zurück
- **Versionshistorie:** die letzten 20 Snapshots pro Page, mit Vorschau und „als Entwurf wiederherstellen"; der Slug bleibt dabei der heutige. Die 21. löscht das Veröffentlichen in derselben Transaktion und gibt ihre Uploads frei
- **Alte Slugs:** Ändert sich der veröffentlichte Slug einer Page oder der Slug einer erreichbaren Collection, leitet der alte Pfad mit 301 direkt auf den heutigen weiter. Nimmt eine andere Seite den alten Slug, gewinnt sie
- Keine geplante Veröffentlichung

### Mehrsprachigkeit

Übersetzt wird **pro Feld** ([ADR 0005](./adr/0005-uebersetzung-pro-feld.md)):

- Eine Block-Struktur pro Page; jedes Textfeld ist `Localized<T>` = `{ de, en }`
- Veröffentlichen ist erst möglich, wenn **beide Sprachen vollständig** und die Pflichtfelder gefüllt sind (Titel, Alt-Texte, Text einer Überschrift, Label und URL eines Link-Buttons); der Editor zeigt fehlende Felder an
- URL-Schema: DE ohne Präfix, EN unter `/en`, Slugs pro Sprache, verknüpft über `hreflang`. Das gilt auch für Modul-Tabs (`/lebenslauf` und `/en/resume`)

### Blocks (v1)

| Block | Inhalt |
| --- | --- |
| Markdown | Überschriften, Absätze, Listen, Links, Code, Inline-Bilder per Drag-and-drop oder Paste |
| Überschrift | Text, Ebene H2–H4, automatischer Anker |
| Bild | Upload, Alt-Text (`Localized`), Caption, Breite (Text, breit, voll) |
| Galerie | Mehrere Bilder als Raster oder Karussell, Lightbox |
| Tabelle | Grid-Editor, Zellen `Localized` |
| Link-Button | Label (`Localized`), URL, Stil |
| Eigenschaft | Zeigt eine Eigenschaft der Collection an, z. B. als Badge; nur auf Multiton-Unterseiten |
| Spalten | 2–3 Spalten mit Blocks, eine Ebene tief, auf dem Smartphone untereinander |
| Trenner/Abstand | Linie oder Leerraum |

Jeder Block-Typ liegt in `packages/blocks/src/<typ>/` und besteht aus `schema.ts` und `render.tsx`; sein Formular liegt im Dashboard (`src/components/blocks/`), weil es dessen Komponenten braucht. Renderer sind **reine React-Komponenten**: kein Fetching, keine Astro-APIs.

### Seiteneditor und Vorschau

- Block-Liste mit Drag-and-drop (dnd-kit), auch in Spalten hinein und heraus; das Formular eines Blocks öffnet sich unter seiner Zeile
- **Live-Vorschau** ohne Reload: Die gemeinsamen Renderer werden per React-Portal in ein iframe auf derselben Origin gerendert, das das CSS der Website lädt. Das CSS ist dadurch isoliert. Die Vorschau rendert in den vier [Referenz-Geräten](#referenz-geräte) (Breite des Geräts, in die freie Fläche skaliert, höchstens 1:1), die Sprache ist umschaltbar
- **„Im Web ansehen":** Die echte Website zeigt den Entwurf über ein kurzlebiges, signiertes Preview-Token
- **Ein Datenpfad:** Aus dem gespeicherten Stand wird eine **aufgelöste Page** (Bild-Varianten, Eigenschaften, gerendertes Markdown). Der Code dafür liegt in `packages/blocks`: Für die Website ruft ihn das API auf, für die Vorschau der Browser mit dem Entwurf im Speicher. Gerendert wird beides mit denselben Komponenten
- **Markdown:** Gespeichert wird Markdown, Bilder darin als `upload:<id>`. Der Editor ist CodeMirror 6 mit der Vorschau daneben (abgenommen in [Phase 4, S1](./phases/4-page-editor.md#design-und-spike))

### Navigation

- Eine gemeinsame, sortierbare Liste aus Modul-Tabs und Collections, mit Sichtbarkeit pro Eintrag
- Ausgeblendete Modul-Tabs liefern 404
- Fest im Code:
  - Home ist fest und steht wie in v2 als letzter Eintrag am rechten Rand; auf schmalen Geräten als Icon
  - Der Footer enthält die Rechtstexte und wie in v2 den Kontakt; der Kontakt lässt sich nicht ausblenden
  - Versteckte Routen (Quiz) erscheinen nie in der Navigation

## Module

Funktional 1:1 aus personal-v2, mit gezielten Änderungen:

| Modul | Änderungen gegenüber v2 |
| --- | --- |
| **Home** | Keine. Der versteckte Herz-Link zur Date-App entfällt bis v2.2.0 |
| **Lebenslauf** | `Localized<T>`; Logo als Upload |
| **Kontakt** | Kontaktmethoden im Dashboard pflegbar: Typ, URL, Reihenfolge, Icon als `{ set: "simple-icons" \| "lucide" \| "custom", name }` mit Picker. Kein SVG-Upload. Inline-SVG wird auf dem Server gerendert. Die Links sind zugleich `sameAs` im JSON-LD |
| **Profilbilder** | Eigenes Modul statt Feld am User; Bildersammlung mit Varianten, ohne Reihenfolge; zufälliges Bild auf der Kontaktseite und im Sidebar-Kopf des Dashboards |
| **Jannegram** | `Location`-Snapshot per Photon-Suche. **Globus auch auf dem Smartphone** (Karte entfällt): three.js direkt, `dpr` ≤ 2, gezeichnet nur bei Bewegung, Touch-Steuerung, halber Globus wie in v2, Landmark als Popup darüber, alle Landmarks als einblendbare Liste, keine Autorotation |
| **Quiz** | Versteckte Route mit `noindex`. **Import und Export als CSV und JSON:** Upload → Vorschau mit Fehlern pro Zeile und Duplikaterkennung → Modus *Ergänzen* oder *Ersetzen* → Übernahme in einer Transaktion; Beispiel-CSV als Vorlage. Neue Steuerung im Stil einer Quizshow: Antwort einloggen, Sicherheitsstufen bei Level 5 und 10, Aufhören, vier Joker ([Regeln](./phases/5-modules.md#quiz-spielregeln)) |
| **Song of the Day** | MongoDB ist Source of Truth, hält aber nur Datum und Track-ID; Titel, Interpret und Cover liegen nur vorübergehend in Redis, weil Spotify dauerhaftes Speichern verbietet. Playlist-ID pro Jahr gespeichert, Sync-Job per `PUT /playlists/{id}/items` mit Debounce; Löschen funktioniert unabhängig von Spotify. Spotify als **Connector** mit verschlüsselten Tokens. Reminder fest um 16, 20 und 22 Uhr als BullMQ-Schedule, mit Magic Link bis Mitternacht. Home zeigt wie v2 den letzten Song bis gestern |
| **Rechtstexte** | Neu. Impressum und Datenschutz, nicht löschbar, im Footer. Markdown pro Sprache, Stand-Datum, unveränderliche Version pro Veröffentlichung, ältere Fassungen im Dashboard einsehbar. Die Datenschutzerklärung fehlt heute und wird neu geschrieben |

MusicBrainz entfällt.

## Referenz-Geräte

Jeder Screen von Website und Dashboard wird in diesen vier Viewports und in beiden Themes geprüft, beim Entwurf, in der Entwicklung und in den E2E-Tests (Playwright-Projekte):

| Gerät | Viewport (CSS px) | Skalierung |
| --- | --- | --- |
| iPhone 17 | 402 x 874 | 3x |
| iPad 11 Zoll, Hochformat | 820 x 1180 | 2x |
| MacBook Air 13 Zoll | 1470 x 956 | 2x |
| 4K-Desktop bei 100 % | 3840 x 2160 | 1x |

- Nichts ragt horizontal über den Viewport hinaus. Seitlich scrollen dürfen nur dafür vorgesehene Boxen (Navigation, Tabellen, Karussell, Übersichts-Streifen).
- Ab 2560px wächst die Root-Schriftgröße auf 125 %. Abstände und Steuerelemente sind in rem angegeben und wachsen mit.

## Website

- **Astro** mit Node-Adapter (SSR) und React Islands, nur für interaktive Teile: Globus, Quiz, Song-Karte
- Inhalte kommen server-to-server vom Public-API; der API-Key bleibt auf dem Server. Antworten werden kurz gecacht, Publish im Dashboard löst einen Purge-Webhook aus. Ist das API nicht erreichbar, liefert die Website bis zu 24 Stunden alte Antworten
- **SEO:**
  - Meta- und OG-Tags pro Page
  - `sitemap.xml`, `robots.txt`, `hreflang`, Canonical-URLs
  - JSON-LD (`Person`, `CreativeWork`)
  - Echte 404-Seite
  - Redirects für alte v2-URLs (als Einträge der Slug-Historie)
- **Design:** Die bestehende Design-Sprache bleibt und wird als Tokens in `packages/tokens` formalisiert. Referenz ist das Design-System [jannegoebel.de website](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX)
- Keine Drittanbieter-Inhalte, kein Tracking und self-hosted Fonts. Damit braucht es **kein Cookie-Banner**

## Dashboard

- Vite, React 19, TanStack Router, Query, Form und Table, hey-api-Client mit zod, i18next DE/EN, Hell- und Dunkel-Theme
- **shadcn nur mit base-ui** (kein radix), Stil lyra; Referenz ist das Design-System [jannegoebel.de dashboard](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS)
- Runtime-Config über `/config.js` statt Build-Zeit-Env: ein Image für alle Umgebungen

## API

Das Fundament wird aus holzhacker übernommen:

- Modul-Layout (`schemas`, `repository`, `service`, `routes.internal`/`routes.public`, `errors`, `plugin`)
- `config.access` auf jeder Route, geprüft durch den Contract-Test
- zod-Env-Konfiguration
- Envelope `{ ok, message, data }` mit stabilen Error-Codes
- OpenAPI für beide Scopes mit Scalar und Export
- BullMQ-Queues: `mail`, `images`, `connectors`, `maintenance`, `alerts`, `website` (Purge-Webhook)
- Presigned Uploads mit sharp-Varianten und dem Lifecycle `attached`/`released`
- Connector-Keyring (AES-256-GCM)

Abweichungen von holzhacker:

- Public-API-Keys gehasht und rotierbar; die Website bekommt einen eigenen Key mit Leserecht
- Kein `bodyLimit` über 1 MB, Uploads gehen direkt in den Bucket. Ausnahme: der Import von Quizfragen
- Released Uploads werden frühestens **7 Tage** nach Freigabe gelöscht. Das lässt ein Fenster für Wiederherstellungen

## Authentifizierung

better-auth mit **einem einzigen Nutzer**:

- Das **First-Setup** legt den Admin über einen Setup-Code aus dem Log an. Danach ist die Registrierung dauerhaft geschlossen; es gibt keine Invites und keine Rollen
- Bearer-Tokens (better-auth Bearer- bzw. Expo-Plugin) kommen erst mit der ersten nativen App; das API ist dafür versioniert

| Methode | Umgebung | Zweiter Faktor |
| --- | --- | --- |
| Username/E-Mail + Passwort | alle | **Mail-OTP**, falls aktiviert |
| Magic Link | alle | keiner, weil derselbe Kanal |
| Google | DEV + PROD | keiner (eigene MFA des Providers) |
| Apple | nur PROD | keiner (eigene MFA des Providers) |

Weitere Regeln:

- Google und Apple werden in den Kontoeinstellungen **verknüpft** und registrieren nie einen neuen User. Damit ist das Relay-Mail-Problem von Apple gelöst. Apple braucht ein Developer-Program-Konto
- **Das Mail-Postfach ist die Vertrauensbasis.** Deshalb muss der M365-Account mit starker MFA geschützt sein
- Der zweite Faktor ist nach dem Setup aus. Fällt der Mailversand aus, schaltet ihn ein Skript auf dem Server ab
- Sessions laufen 30 Tage; für sensible Aktionen (Provider verknüpfen, MFA ändern, Passwort ändern) braucht es eine frische Anmeldung (`freshAge`, 1 Stunde)
- Rate-Limits in Redis für Sign-in, Magic Link und OTP
- **Später:** Passkeys als zweiter Faktor, der unabhängig vom Postfach ist

## Mail

- Versand über die `mail`-Queue mit react-email-Templates in DE und EN
- **Produktion:** Microsoft Graph `sendMail` als `info@jannegoebel.de`, mit App-only-Auth (Entra-App mit `Mail.Send`), beschränkt auf dieses Postfach per RBAC for Applications. Ein Alert kommt 30 Tage vor Ablauf des Secrets bzw. Zertifikats
- **Entwicklung, Tests, E2E:** SMTP gegen Mailpit über dieselbe `MailTransport`-Abstraktion
- **DNS bei IONOS:**
  - DKIM in M365 aktivieren
  - DMARC zuerst `p=none` mit Reports, später `p=quarantine`
  - SPF auf `v=spf1 include:spf.protection.outlook.com -all`

## Logging, Audit, Alerting

- **Logging:** pino als JSON in Prod, pretty in der Entwicklung; Redaction in jeder Tiefe; Request-ID als Echo; Health-Checks ungeloggt
- **Audit-Log** (`audit-events`, 12 Monate): Sign-ins, Fehlversuche, Änderungen an MFA, Passwort und Providern, API-Keys, Publish, Delete, Wiederherstellen. IP-Adressen gekürzt. Im Dashboard einsehbar
- **Alert-Mails** (Queue `alerts`, dedupliziert und gedrosselt):
  - neues Gerät
  - Häufung von Fehlversuchen
  - Änderungen an Passwort, MFA oder Providern
  - Häufung von 5xx-Fehlern
  - endgültig fehlgeschlagene Jobs
  - Connector ohne gültige Autorisierung
  - Graph-Secret läuft ab
- **Extern:**
  - Uptime-Monitor (Free-Tier, z. B. UptimeRobot oder Better Stack) auf Website, `api/health` und Dashboard
  - healthchecks.io als Heartbeat für das Backup

## Sicherheit

Der CRA dient als Leitlinie:

| Ziel | Maßnahme |
| --- | --- |
| Komponenten kennen | CycloneDX-SBOM pro Release (Workspace und Images), am GitHub-Release und als Attestation |
| Schwachstellen beheben | Dependabot (npm, Docker, Actions; gruppiert, Security-Updates sofort), Trivy-Scan der Images, Patch-Release für `fix(deps)` |
| Code-Analyse | CodeQL, Secret Scanning mit Push Protection |
| Meldeweg | `SECURITY.md`, `/.well-known/security.txt`, private Vulnerability Reports |
| Sichere Defaults | CSP, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; Cookies `Secure`/`HttpOnly`/`SameSite`; CORS nur für das Dashboard |
| Vertraulichkeit | Connector-Secrets verschlüsselt, API-Keys gehasht, Redaction, keine Secrets im Frontend |
| Angriffsfläche | Presigned Uploads, Rate-Limits, MongoDB und Redis nicht im Proxy-Netz, kein Runner auf dem Server |
| Integrität | Images mit Provenance-Attestation, Deploy über Version bzw. Digest |
| Resilienz | Siehe [Betrieb](#betrieb) |
| Vorfälle | Alerting und `docs/runbooks/incident.md` (Keys rotieren, Sessions widerrufen) |
| Support | Nur die neueste Version erhält Fixes |

## Releases und Deployment

- **SemVer ab `2.1.0`**: eine Version für die ganze Plattform; Conventional Commits und release-please
- Ablauf:
  1. Merges nach `main` laufen durch die CI, aber deployen nicht
  2. Der Merge des **Release-PRs** setzt den Tag `vX.Y.Z`
  3. Die CI baut die Images, erzeugt SBOM und Attestation und veröffentlicht nach GHCR und ins GitHub-Release
  4. Danach folgt der Deploy
- **CI** läuft auf GitHub-hosted Runnern. Fork-Workflows brauchen eine Freigabe
- **Deploy:** Der Job `deploy` im geschützten Environment `production` verbindet sich per SSH mit dem Server. Der Key ist per Forced Command an `deploy.sh <version>` gebunden ([ADR 0007](./adr/0007-oeffentliches-repo-ssh-deploy.md))
- **Rollback:** den vorherigen Tag deployen. Migrationen sind abwärtskompatibel, oder das Release wird im Changelog als nicht umkehrbar markiert
- Das API meldet unter `/status` die Version und den Commit

## Betrieb

- Ein Hetzner-Host (CX32, nbg1), Traefik, Compose mit API, Worker, Website, Dashboard, MongoDB (Replica Set) und Redis
- **Backup:**
  - nächtlich `mongodump`, verschlüsselt mit age, in ein eigenes S3-Präfix
  - Aufbewahrung: 7 tägliche, 4 wöchentliche, 6 monatliche Stände
  - Heartbeat an healthchecks.io
- Zusätzlich bleiben die Hetzner-Server-Backups bestehen
- **Restore-Runbook** und dokumentierter **Probe-Restore vor dem Go-live**, danach jährlich

## Tests

| Ebene | Werkzeug | Umfang |
| --- | --- | --- |
| API | tap, mongodb-memory-server (Replica Set), Redis, undici MockAgent | Harness aus holzhacker, Access-Matrix, Contract-Test, Flow-Tests; Coverage wird erzwungen |
| Packages | tap | Block-Schemas, Vollständigkeit der Übersetzungen, Markdown-Pipeline, CSV/JSON-Import |
| E2E | Playwright gegen `compose.e2e.yml` mit Seed | Flows in Dashboard und Website; Magic Link und OTP über die Mailpit-API |

## Migration und Go-live

- Inhalte migriert ein einmaliges, idempotentes Skript `migrate-from-v2`:
  - es liest die v2-Datenbank nur lesend und schreibt über die Services von v2.1
  - Bilder werden kopiert, nicht verschoben
  - Dry-Run mit Bericht
- Den Nutzer und die Spotify-Autorisierung richtest du neu ein
- **Bis zum Go-live wird nichts deployt;** die Entwicklung läuft lokal
- **Parallelbetrieb** erst in der Go-live-Phase: `next.jannegoebel.de`, `dashboard.next.` und `api.next.` (Website und Dashboard mit Basic Auth, alles `noindex`), komplett getrennt von v2. Die Migration läuft zuerst gegen eine Kopie der v2-Datenbank
- **Cutover:** finale Migration, Traefik leitet auf v2.1 um, Redirects für alte URLs greifen. Der v2-Stack bleibt etwa 2 Wochen als Rückfallebene erhalten
