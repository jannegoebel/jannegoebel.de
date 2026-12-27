# api

Fastify-API für Website und Dashboard. Konzept, Glossar und Plan stehen in [`docs/`](../../docs/).

## Start

Das API läuft auf http://127.0.0.1:4110 und braucht MongoDB und Redis aus `docker-compose.dev.yml` (`pnpm services:up` an der Wurzel). Es startet nicht, wenn MongoDB oder Redis fehlen oder MongoDB kein Replica Set ist; ein fehlgeschlagener Start schließt, was schon verbunden war, und endet mit Code 1. Fällt Redis später aus, loggt das API das einmal und läuft weiter. `SIGTERM` und `SIGINT` beenden es nach höchstens 10 Sekunden.

| Adresse                             | Inhalt                                                |
| ----------------------------------- | ----------------------------------------------------- |
| http://127.0.0.1:4110/internal/docs | API-Referenz für das Dashboard (Scalar)               |
| http://127.0.0.1:4110/public/docs   | API-Referenz für die Website und andere Consumer      |
| http://127.0.0.1:4110/health        | 503, solange MongoDB oder Redis fehlen; nicht geloggt |

Jede Route in `/internal/v1` und `/public/v1` muss `config.access` setzen (`anonymous`, `user` oder `consumer`), sonst startet das API nicht. Routen mit `user` lesen bei jeder Anfrage die Session und antworten ohne Anmeldung mit `401`; ändern sie etwas, verlangen sie zusätzlich den `Origin` des Dashboards, sonst `403`. Danach trägt jede Log-Zeile die `userId`. Die OpenAPI-Dokumente zeigen den Wert als `x-access`. Ihr `info.version` ist die Vertragsversion `1`, nicht die Plattform-Version, damit ein Release die committeten Dokumente nicht veralten lässt. Die Plattform-Version und den Commit meldet `/internal/v1/status`.

## Worker

Hintergrundarbeit läuft in einem zweiten Prozess, `src/worker.ts`. Er nutzt dieselbe Umgebung und dieselben Dienste wie das API; seine einzige Route ist http://127.0.0.1:4112/health (`WORKER_PORT`). Das API stellt Jobs über BullMQ in Redis ein, der Worker führt sie aus.

Eine Queue wird einmal mit `defineQueue` beschrieben (`src/infrastructure/jobs.ts`), beide Seiten nutzen diese Definition:

```ts
app.jobs.producer(queue).add(data, { id }); // API: gleiche id nur einmal, solange der Job offen ist
app.jobs.worker(queue, async (data) => {}); // Worker
```

- Ein fehlgeschlagener Job läuft erneut, mit wachsendem Abstand. Nach dem letzten Versuch steht `job_failed` im Log. `UnrecoverableError` beendet ihn sofort.
- Was ein Job enthält, wird nie geloggt. In Redis bleibt nichts von ihm zurück, wenn er erledigt oder gescheitert ist.
- Beim Beenden wartet der Worker auf laufende Jobs. Ein Job kann nach einem harten Abbruch noch einmal laufen und muss das vertragen.
- Fällt Redis aus, wird das einmal geloggt; danach arbeitet der Worker von selbst weiter.
- `producer(queue).schedule(id, cron, data)` plant einen Job wiederkehrend, in Berliner Zeit.

## Alerts und Wartung

Sicherheitsrelevante Audit-Ereignisse gehen an die Queue `alerts` (`src/alerts/`). Der Worker entscheidet nach den Regeln aus dem Phasenplan, drosselt in Redis und schickt die Mail an den Nutzer:

- sofort: neues Gerät, Passwort geändert oder zurückgesetzt, zweiter Faktor an oder aus, Google verknüpft oder getrennt
- 5 Fehlversuche in 15 Minuten über alle IPs: höchstens einer pro Stunde, mit Anzahl
- ein Job, der endgültig scheitert: höchstens einer pro Stunde und Queue; nicht für `mail` und `alerts` selbst, die nur loggen

Neue Geräte erkennt ein eigenes Cookie mit zufälliger ID (1 Jahr); gespeichert wird nur ihr Hash. Die erste Anmeldung nach dem Setup ist kein neues Gerät.

Die Queue `maintenance` läuft täglich um 8 Uhr. Mit `MAIL_TRANSPORT=graph` prüft sie `GRAPH_SECRET_EXPIRES_AT` und meldet den Ablauf ab 30 Tagen vorher wöchentlich, in der letzten Woche täglich.

## Notfall

Kommen keine Mails an, hilft nur die Shell auf dem Server:

```sh
pnpm --filter api user:recover                    # zweiter Faktor aus, alle Sessions beendet
pnpm --filter api user:recover --email neu@x.de   # dazu eine neue Adresse, die per Link und Passwort bestätigt wird
```

Im Container: `node dist/scripts/recover-user.js`. Das Skript macht auch offene Links und vertraute Geräte ungültig und steht als `user.recovered` im Audit-Log.

## Mails

`app.mail.send(message)` stellt im API eine Mail ein; der Worker rendert und verschickt sie (`src/mail/`). Texte stehen in `messages.ts`, das Layout nach dem Design-System in `layout.tsx`. In der Entwicklung landet alles in Mailpit: http://127.0.0.1:8126.

`pnpm --filter api email:preview` zeigt auf http://127.0.0.1:4114 jede Mail in beiden Sprachen, hell und dunkel, mit Text-Fassung. Eine neue Mail braucht einen Eintrag in `emails/samples.ts`; damit ist sie auch getestet.

Alerts nennen Zeit (Berliner Zeit), Gerät und gekürztes Netz. Adressen, Codes und Links stehen nie im Log. Vorübergehende Zustellfehler führen zu bis zu 6 Versuchen in etwa 5 Minuten. Lehnt der Server eine Mail endgültig ab oder scheitert das Template, gibt es keinen weiteren.

In Produktion verschickt Microsoft Graph statt SMTP (`MAIL_TRANSPORT=graph`, [ADR 0006](../../docs/adr/0006-mail-ueber-microsoft-graph.md)). Dafür sind die `GRAPH_…`-Variablen nötig, die `MAIL_…`-Variablen für SMTP entfallen.

## Authentifizierung

better-auth läuft unter `/internal/v1/auth/*` (`src/auth/`) und steht nicht im OpenAPI-Dokument; das Dashboard nutzt dafür den Client von better-auth. Der Proxy reicht nur die Pfade aus `AUTH_ENDPOINTS` durch. Ein neuer Pfad braucht dort einen Eintrag und einen Test.

Die Session steht in einem `HttpOnly`-Cookie, nie in einer Antwort. Links in Mails führen auf eine Seite im Dashboard, das Token steht im Fragment. Limits gelten pro IP in Redis (Anmeldung 5 pro Minute, angeforderte Mails 3 in 5 Minuten) und pro Empfänger (1 Mail pro Minute, 10 pro Stunde).

Der zweite Faktor ist ein Code per Mail nach dem Passwort. Passwort, zweiten Faktor und Google ändern verlangt eine Anmeldung, die höchstens eine Stunde alt ist (`SESSION_NOT_FRESH`). Google braucht `GOOGLE_CLIENT_ID` und `GOOGLE_CLIENT_SECRET`; ohne beide erscheint es nirgends.

Die Adresse bestätigt `POST /internal/v1/email-verification` mit dem Link aus der Mail und dem Passwort, nicht better-auths `GET /verify-email`.

## First-Setup

Solange es keinen Nutzer gibt, schreibt das API bei jedem Start einen Setup-Code ins Log, als Warnung (`setup_open`, Feld `setupCode`) und speichert nur dessen Hash. `POST /internal/v1/setup` legt mit dem Code den einzigen Nutzer an; danach ist das Setup dauerhaft zu.

## Audit-Log

`app.audit.record({ type, outcome, method, client })` hält ein sicherheitsrelevantes Ereignis fest (`src/modules/audit/`). Es wirft nie: Ein verlorener Eintrag steht als `audit_event_lost` im Log. MongoDB löscht Einträge nach einem Jahr. Neue Ereignisse kommen in `AUDIT_EVENT_TYPES`.

## Ortssuche

`GET /internal/v1/locations?search=` fragt [Photon](https://github.com/komoot/photon) (`src/modules/locations/`), ohne den Betreiber der Website zu nennen. Der öffentliche Server ist für gelegentliche Suchen gedacht: Das API schickt höchstens eine pro Sekunde und behält Antworten 24 Stunden in Redis, unter einem Hash der Anfrage. Einen eigenen Server setzt `PHOTON_URL`.

## Konfiguration

Das API liest seine Konfiguration beim Start aus der Umgebung; `dev` lädt dazu `environments/.env.development`. Vorlage mit den Entwicklungswerten:

```sh
cp environments/.env.example environments/.env.development
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" >> environments/.env.development
```

Fehlt die Datei, bricht `dev` sofort ab. Ist eine Variable ungültig, beendet sich das API mit einer Liste aller Probleme; die Liste nennt Variable und Regel, nie den Wert. Variablen und Regeln stehen in `src/config/environment.ts`. Variablen aus der Shell haben Vorrang vor der Datei.

## Tests

tap 21 führt TypeScript über den Loader `@oxc-node/core` aus; das TypeScript-Plugin von tap ist abgeschaltet, damit die Tests mit TypeScript 7 laufen. Die Coverage muss bei 100 % liegen, sonst scheitert `pnpm test`. `prepare` führt `tap build` aus, damit schon der erste Lauf nach `pnpm install` die richtige Plugin-Liste nutzt.

MongoDB läuft in den Tests im Speicher (`mongodb-memory-server`, lädt das Binary beim ersten Lauf). Redis kommt aus der Compose-Datei; eine andere Instanz setzt `TEST_REDIS_URL`.

`buildTestApp(t)` in `test/helpers/app.ts` baut die echte App mit eigener Datenbank und eigenem Redis-Präfix; beides wird nach dem Test entfernt. `test/contract.test.ts` prüft jede dokumentierte Route (`operationId`, Tag, Summary, `x-access`, benannte Schemas, Envelope, deklarierte Fehlercodes), dass das Public-Dokument keine internen Schemas und keine Felder für Secrets enthält und dass `openapi/` aktuell ist.

Kein Test fragt den echten Photon: `fakePhoton(t)` in `test/helpers/photon.ts` startet einen Ersatz, dessen Adresse in `PHOTON_URL` kommt.

## Skripte

Aufruf aus dem Repo mit `pnpm --filter api <skript>`.

| Skript                   | Was es tut                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `dev`                    | Startet API und Worker mit dem oxc-Loader im Watch-Modus; einzeln mit `dev:api` und `dev:worker`                             |
| `build`                  | Kompiliert `src` nach `dist`                                                                                                 |
| `start`, `start:worker`  | Startet das gebaute API bzw. den gebauten Worker                                                                             |
| `check:types`            | Typprüfung von `src` und `test`                                                                                              |
| `lint`                   | oxlint mit der Konfiguration an der Wurzel                                                                                   |
| `format`, `format:check` | oxfmt, schreibend oder prüfend                                                                                               |
| `test`                   | tap mit erzwungener Coverage                                                                                                 |
| `email:preview`          | Zeigt alle Mails im Browser                                                                                                  |
| `openapi:export`         | Schreibt `openapi/internal.json` und `openapi/public.json`; nach jeder Änderung an einer Route ausführen und beide committen |
| `check`                  | Typen, Lint, Format und Tests                                                                                                |
| `api-keys:create <name>` | Legt einen Key für `/public/v1` an und zeigt ihn einmal, z. B. `website` für `API_KEY` der Website in der Entwicklung        |
