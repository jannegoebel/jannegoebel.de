# Phase 1 – Auth, Mail, Audit

Ziel: Eine frische Installation lässt sich einrichten, und nur der Nutzer kommt ins Dashboard: mit Passwort, Magic Link oder Google und auf Wunsch mit einem Code per Mail als zweitem Faktor. Sicherheitsrelevante Ereignisse stehen im Audit-Log, die wichtigen kommen zusätzlich als Alert per Mail. Siehe [plan.md](../plan.md#1--auth-mail-audit) und [app.md](../app.md#authentifizierung).

Grundlage ist die [Phase 1 von holzhacker](../../../holzhacker/holzhacker-docs/phases/1-first-setup-and-sign-in.md). Übernommen werden Setup-Code, better-auth-Einbindung, Rate-Limits, Mail-Queue und Mail-OTP. Neu gegenüber holzhacker sind Username, Magic Link, Google nur zum Verknüpfen, Graph, Audit-Log, Alerts und der eigene Worker-Prozess.

## Entscheidungen dieser Phase

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Auth | better-auth unter `/internal/v1/auth/*`, nicht im OpenAPI-Dokument; das Dashboard nutzt dafür den Client von better-auth. Alles andere bleibt im eigenen Vertrag | Wie holzhacker |
| First-Setup | Solange es keinen Nutzer gibt, schreibt das API bei jedem Start einen Setup-Code ins Log (8 Zeichen ohne 0, O, 1, I). Gespeichert wird nur der Hash | Nur wer Zugang zum Server hat, kann eine frische Installation übernehmen |
| Registrierung | Dauerhaft geschlossen: `sign-up` ist abgeschaltet, Magic Link und Google legen nie einen Nutzer an. Ein eindeutiger Index sorgt dafür, dass es höchstens einen Nutzer gibt | [ADR 0001](../adr/0001-ein-nutzer-reines-replacement.md); auch zwei gleichzeitige Setups ergeben nur einen Nutzer |
| Passwort | 10 bis 128 Zeichen, keine Regeln zur Zusammensetzung. Ändern und Zurücksetzen beenden alle anderen Sessions | Länge zählt; wie holzhacker |
| Username | Plugin `username`; das Anmeldefeld nimmt Username oder E-Mail. `/is-username-available` ist abgeschaltet | Der Endpunkt würde den Username verraten |
| Magic Link | 15 Minuten gültig, einmal nutzbar, gehasht gespeichert. Nur an die verifizierte Adresse des Nutzers; die Antwort ist immer dieselbe | better-auth ruft den Versand auch für unbekannte Adressen auf, das API könnte sonst Mails an Fremde schicken. Bei einem unverifizierten Nutzer würde better-auth außerdem das Passwort löschen |
| Links in Mails | Sie führen auf eine Seite im Dashboard, das Token steht im Fragment (`/magic-link#token=…`). Angemeldet wird erst per Klick auf „Anmelden" | Das Postfach liegt in M365. Link-Scanner rufen Adressen vorab auf und könnten ein einmaliges Token verbrauchen; ein Fragment landet zudem in keinem Server-Log |
| Zweiter Faktor | Plugin `twoFactor`, nur Code per Mail: 6 Ziffern, 5 Minuten gültig, gehasht, 5 Versuche, neu senden nach 30 s. „Diesem Gerät 30 Tage vertrauen" ist wählbar. Er greift nur nach dem Passwort. Nach dem Setup ist er aus; die Übersicht weist darauf hin, bis er aktiviert ist | [app.md](../app.md#authentifizierung) |
| Google | Nur für den verknüpften Account: `disableSignUp` und `disableImplicitLinking`. Tokens von Google werden nicht gespeichert. Ohne Zugangsdaten in der Env erscheint Google nirgends | Ohne `disableImplicitLinking` würde ein Google-Konto mit derselben E-Mail automatisch verknüpft |
| Apple | Phase 6 | Braucht den Developer-Account |
| Bearer-Tokens | Erst mit der ersten nativen App | Bis dahin gibt es keinen Client dafür, und ein zweiter Weg zur Session wäre zusätzliche Angriffsfläche |
| Sessions | Cookie, 30 Tage, täglich verlängert, `HttpOnly`, `SameSite=Lax`, in Produktion `Secure`. Die Session wird bei jeder Anfrage gelesen | Ein Widerruf wirkt sofort |
| Session-Liste | Eigene Routen im Vertrag statt `/list-sessions` und `/revoke-*` von better-auth | better-auth verlangt für die Liste eine frische Anmeldung und liefert die Session-Tokens mit aus |
| Sensible Aktionen | Passwort und zweiten Faktor ändern, Google verknüpfen oder trennen verlangen eine Anmeldung, die höchstens 1 Stunde alt ist (`freshAge`, sonst `session_not_fresh`). Das Dashboard führt dann durch eine neue Anmeldung und zurück | [app.md](../app.md#authentifizierung) |
| CSRF | Schreibende Routen mit Zugriff `user` prüfen den `Origin`, zusätzlich zu `SameSite` und CORS | Die Website liegt auf derselben Site; `SameSite` allein trennt sie nicht vom API |
| Rate-Limits | In Redis, pro Client-IP: Anmeldung 5 pro Minute, Mails anfordern 3 pro 5 Minuten, Setup-Code 5 pro Minute. Dazu pro Empfänger 60 s Abstand und höchstens 10 angeforderte Mails pro Stunde. Keine Kontosperre | Wechselnde IPs können das Postfach nicht fluten; eine Sperre könnte jeder Fremde gegen dich auslösen |
| Worker | Eigener Prozess `src/worker.ts` mit den Queues `mail`, `alerts` und `maintenance`; `pnpm dev` startet beide. `GET /health` auf eigenem Port | Phase 6 betreibt API und Worker als getrennte Container |
| Mail | react-email in DE und EN, in der Sprache des Nutzers, immer mit Text-Fassung. `MailTransport` als Schnittstelle: `smtp` (Entwicklung, Tests, E2E) und `graph` (Produktion), gewählt über `MAIL_TRANSPORT` | [ADR 0006](../adr/0006-mail-ueber-microsoft-graph.md) |
| Graph | App-only mit Client-Secret über `fetch`, ohne SDK. Versand als MIME, das nodemailer erzeugt | Beide Transporte verschicken dieselbe Nachricht, samt Text-Fassung und eingebettetem Logo |
| Ablauf des Graph-Secrets | Datum in `GRAPH_SECRET_EXPIRES_AT`; ein täglicher Job alarmiert ab 30 Tagen davor | Das Datum über Graph zu lesen bräuchte eine weitere, breitere Berechtigung |
| Audit-Log | Collection `audit-events`, 12 Monate per TTL-Index, nur anhängend. Nie enthalten: Passwörter, Codes, Tokens, eingegebene Usernames | Wer sich vertippt, schreibt sein Passwort leicht ins Username-Feld |
| IP-Adressen | Im Audit-Log und in Alerts gekürzt: IPv4 auf /24, IPv6 auf /48 | Fehlversuche enthalten auch Adressen fremder Personen |
| Notfall | Skript `user:recover`, nur mit Shell-Zugang zum Server: schaltet den zweiten Faktor ab und beendet alle Sessions; auf Wunsch setzt es eine neue E-Mail-Adresse und schickt die Bestätigung dorthin | Fällt der Mailversand aus, kommen weder Codes noch Magic Links an. Ein Tippfehler in der Adresse beim Setup lässt sich sonst nicht beheben |
| Neues Gerät | Zufällige ID in einem eigenen Cookie (1 Jahr), auf dem Server gehasht. Unbekannte ID bei erfolgreicher Anmeldung bedeutet neues Gerät | IP und User-Agent ändern sich zu oft |
| Fehlercodes | Codes von better-auth bildet der Auth-Client im Dashboard auf eigene `snake_case`-Codes ab, übersetzt wie alle anderen | Ein Vokabular; die Typprüfung findet fehlende Übersetzungen |
| Status-Route | `GET /internal/v1/status` wechselt von `anonymous` auf `user` | Version und Commit gehen nur den Nutzer etwas an; `/health` bleibt offen |
| Nicht in dieser Phase | Apple, Passkeys, E-Mail-Adresse ändern, API-Keys, Alerts für 5xx-Häufung und Connectors, Reminder-Links für Song of the Day | Kommen mit der Phase, die sie braucht. Der Reminder (Phase 5) braucht eine längere Gültigkeit als 15 Minuten |

### Ports

| Dienst | Entwicklung | E2E |
| --- | --- | --- |
| Worker (`/health`) | `127.0.0.1:4112` | `127.0.0.1:4113` |
| Mail-Preview | `127.0.0.1:4114` | – |

### Alerts in dieser Phase

| Ereignis | Alert |
| --- | --- |
| Anmeldung von einem neuen Gerät | Sofort; nicht bei der ersten Anmeldung nach dem Setup |
| 5 Fehlversuche in 15 Minuten, über alle IPs | Höchstens einer pro Stunde, mit Anzahl |
| Passwort geändert oder zurückgesetzt | Sofort |
| Zweiter Faktor an- oder abgeschaltet | Sofort |
| Google verknüpft oder getrennt | Sofort |
| Job endgültig fehlgeschlagen | Höchstens einer pro Stunde und Queue. Scheitert die Mail selbst, bleibt nur der Log-Eintrag |
| Graph-Secret läuft ab | Einmal pro Woche ab 30 Tagen vorher, täglich in der letzten Woche |

Jeder Alert nennt Zeitpunkt, Gerät und gekürzte IP und verlinkt auf die Kontoseite („Das warst du nicht?").

## Slices

Jeder Slice ist ein Commit auf `develop`. Du prüfst ihn, bevor er committet wird. Design und API können parallel laufen; die Dashboard-Slices brauchen X1 und die jeweiligen API-Slices.

### Design (`X`)

**X1 – Seiten und Mails im Design-System**
- Vorhanden sind „Anmelden" und die Code-Eingabe. Neu im [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS):
  - First-Setup in zwei Schritten (Code, Konto) und „Prüfe dein Postfach"
  - Code-Seite, Magic-Link-Seite, E-Mail bestätigt, Passwort vergessen und zurücksetzen, abgelaufener Link
  - Kontoseite: Profil und Sprache, Passwort, zweiter Faktor, Google, Sessions, Darstellung
  - Audit-Log mit Filter, auf dem iPhone als Liste
- Mail-Layout in Hell und Dunkel: eine Hauptaktion als Button, darunter der Link als Text
- Prüfung: alle Seiten in den vier Referenz-Geräten und beiden Themes; **du gibst sie frei, bevor D2 beginnt**

### API (`apps/api`, `A`)

**A1 – Queues und Worker**
- BullMQ mit `createJobQueue` aus holzhacker, getrennt in Producer (API) und Worker; Wiederholungen mit Backoff, eigenes Redis-Präfix pro Test-App
- `src/worker.ts` mit Graceful Shutdown und `/health`; `dev` startet API und Worker nebeneinander, dazu `dev:api` und `dev:worker`
- Prüfung: Ein Job überlebt den Neustart des Workers; ohne Redis antwortet `/health` mit 503

**A2 – Mail-Pipeline**
- Env: `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM`; Zugangsdaten gehen nur über TLS
- React-Templates mit `@react-email/render` in DE/EN: Bestätigung, Magic Link, Zurücksetzen, Code. Ohne `@react-email/components` (nicht mehr gepflegt) und ohne das Paket `react-email`, das einen Bundler und einen Dev-Server mitbringt; die Bausteine stehen in `src/mail/layout.tsx`
- `pnpm --filter api email:preview` zeigt jede Mail in beiden Sprachen und Themes. Die Text-Fassung wird geschrieben, nicht aus dem HTML abgeleitet
- Das Template für Alerts kommt mit A9
- Template-Fehler werden nicht wiederholt, Zustellfehler schon. Adressen, Codes und Links stehen nie im Log. Erledigte Jobs werden sofort gelöscht
- Tests: Rendering in beiden Sprachen, Queue bis Transport, Wiederholungen

**A3 – Graph-Transport**
- Env als Union: `MAIL_TRANSPORT=smtp` mit den Variablen aus A2, `graph` mit `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `GRAPH_SECRET_EXPIRES_AT`
- Token über Client Credentials, im Speicher gehalten und vor Ablauf erneuert; `POST /users/{MAIL_FROM}/sendMail` mit MIME in base64
- 429, 5xx und Netzwerkfehler werden wiederholt, frühestens nach `Retry-After`; andere 4xx sofort aufgegeben. Dasselbe gilt für endgültige SMTP-Fehler (5xx)
- Graph legt jede Mail in „Gesendete Elemente" ab; für MIME ist kein Schalter dagegen dokumentiert. Abgelaufene Links und Codes sammeln sich dort
- Tests gegen `undici` MockAgent. Der Versand über das echte Postfach wird erst in Phase 6 geprüft, weil die Entra-App vorher fehlt

**A4 – Audit-Log**
- `audit.record(event)` mit festem Ereignis-Typ (z. B. `sign_in`, `password.changed`), Ergebnis, Methode, gekürzter IP, Browser und System. Gespeichert werden nur bekannte Namen, nie der `User-Agent` selbst
- TTL-Index über 12 Monate, Index für Typ und Zeit
- `GET /internal/v1/audit-events` (`user`): neueste zuerst, Cursor, Filter nach Typ und Ergebnis
- Zugriff `user` wird ab hier durchgesetzt, damit die Route nie offen steht; bis A6 ist niemand angemeldet, sie antwortet also immer `unauthorized`
- Schlägt ein Eintrag fehl, wird das geloggt; die Anmeldung läuft weiter
- Tests: Paginierung, Filter, Kürzung für IPv4 und IPv6

**A5 – Authentifizierung**
- better-auth mit MongoDB-Adapter und Transaktionen, Plugins `username` und `magicLink`; `BETTER_AUTH_SECRET` mit mindestens 32 Zeichen
- E-Mail-Verifizierung, Passwort vergessen, zurücksetzen und ändern; die Mails laufen über A2
- Rate-Limits und Grenzen pro Empfänger; nicht benötigte Pfade von better-auth sind abgeschaltet
- Sign-ins, Fehlversuche und Passwort-Änderungen landen im Audit-Log
- Umgesetzt:
  - Statt `disabledPaths` gibt es eine Allowlist: Der Proxy reicht nur die Pfade durch, die das Dashboard braucht. Alle anderen antworten mit 404, auch solche, die ein Update von better-auth neu mitbringt
  - Das Session-Token steht nur im `HttpOnly`-Cookie; better-auth gibt es auch in `/sign-in/*`, `/magic-link/verify` und `/get-session` zurück, der Proxy entfernt es dort
  - Ein fehlgeschlagener Magic Link antwortet mit `400` und dem Code (z. B. `INVALID_TOKEN`) statt mit einer Weiterleitung, weil das Dashboard ihn per `fetch` prüft
  - Magic Link und Reset gehen nur an die verifizierte Adresse, die Verifizierung nur an eine unverifizierte. Die Antwort ist immer dieselbe; das Audit-Log hält fest, ob eine Mail rausging (`link.requested`, neu `password.reset_requested`)
  - Kontingente pro IP: Anmeldung mit E-Mail, Username und Magic Link zählen gemeinsam, ebenso die drei Arten angeforderter Mails. Die IP kommt aus Fastify (`TRUST_PROXY`), nicht aus einem Header des Clients
  - Tokens von Reset-Links liegen wie Magic Links nur als Hash in MongoDB; Verifizierungslinks sind signiert und werden nicht gespeichert
  - Die Indexe von better-auth werden beim Start abgewartet, damit die eindeutigen ab der ersten Anfrage gelten
- Tests: jeder Weg mit Erfolg und Fehlschlag; Magic Link für unbekannte und unverifizierte Adressen verschickt nichts; Token nur einmal nutzbar; Reset beendet Sessions; Limits über gefälschte `X-Forwarded-For` nicht umgehbar

**A6 – Zugriff und Konto**
- `config.access: "user"` wird durchgesetzt, `unauthorized` ohne Session; `Origin`-Prüfung; `userId` in jeder Log-Zeile
- `GET` und `PATCH /internal/v1/me`: Name, Username, E-Mail, Sprache, zweiter Faktor, verknüpfte Provider
- `GET /internal/v1/me/sessions`, `DELETE …/{id}`, `DELETE …/others`: Gerät, letzte Aktivität, aktuelle Session markiert, nie das Token
- Testmatrix über jede dokumentierte Route als `anonymous` und `user`; der Contract-Test verlangt `unauthorized` auf `user`-Routen
- `GET /internal/v1/status` wird `user`
- Umgesetzt:
  - Die Session wird bei jeder Anfrage auf eine `user`-Route gelesen; erneuert better-auth sie (einmal am Tag), geht das neue Cookie mit der Antwort zurück
  - Schreibende `user`-Routen verlangen den `Origin` des Dashboards, sonst `forbidden`. Der Contract-Test verlangt, dass sie `forbidden` deklarieren
  - `PATCH /me` ändert nur Name und Sprache, wie im Design; Username und E-Mail bleiben in Phase 1 fest
  - `/me` sagt zusätzlich, wann das Passwort zuletzt geändert wurde („Zuletzt geändert am" im Design)
  - Sessions zeigen Gerät, gekürztes Netz, Anmeldung und letzte Aktivität. Die letzte Aktivität ist ein eigenes Feld, auf 5 Minuten genau, weil better-auth `updatedAt` nur einmal am Tag setzt
  - Die aktuelle Session lässt sich auch beenden; das meldet ab. Beenden steht als `session.revoked` im Audit-Log
  - `GET /internal/v1/status` bleibt bis E1 `anonymous`, wie unter „Reihenfolge" beschrieben

**A7 – First-Setup**
- `GET /internal/v1/setup` (`anonymous`): ob das Setup offen ist
- `POST …/setup/code` prüft nur den Code; `POST …/setup` legt den Nutzer an (Name, Username, E-Mail, Passwort, Sprache) und schickt die Verifizierung
- Danach `setup_done`; ein falscher Code ergibt `setup_code_invalid`
- Bestätigen der Adresse verlangt das Passwort: `POST /internal/v1/email-verification` (`anonymous`) mit Token aus dem Link und Passwort, im Kontingent der Anmeldung. `GET /verify-email` von better-auth fällt aus der Allowlist. Sonst könnte bei einem Tippfehler im Setup die fremde Person mit dem Link die Adresse bestätigen, danach ein neues Passwort anfordern und das Konto übernehmen. Ein falsches Passwort und ein ungültiger Link ergeben denselben Fehler. Bei einem Tippfehler hilft `user:recover` (A9), das dafür auch die Adresse ändern kann
- Die Seite „E-Mail bestätigen" (`PageEmailVerified`) im Design-System hat dafür ein Passwortfeld (freigegeben)
- Tests: vollständiger Ablauf, falscher Code, zwei gleichzeitige Setups, Fehler ohne Rückstände; Bestätigen ohne, mit falschem und mit richtigem Passwort
- Umgesetzt:
  - Der Code steht als `setup_open` mit dem Feld `setupCode` im Log des API, nicht des Workers. Er gilt bis zum nächsten Start oder bis das Setup fertig ist
  - Höchstens ein Nutzer: Jeder Nutzer trägt `singleton: true` unter einem eindeutigen Index. Auch direkt über better-auth entsteht kein zweiter
  - Nutzer und Passwort werden nacheinander angelegt; scheitert das zweite, wird der Nutzer wieder gelöscht. Eine gemeinsame Transaktion bietet better-auth nur über ein internes Paket
  - Der Username wird klein gespeichert, die Schreibweise aus dem Setup bleibt als `displayUsername` erhalten
  - Eigene Limits zählen IPv4-Adressen einzeln und IPv6 pro /48-Netz. Die Bestätigung teilt sich das Kontingent mit der Anmeldung
  - Die Bestätigung meldet nicht an; das Dashboard meldet danach mit dem eingegebenen Passwort an (D2)

**A8 – Zweiter Faktor und Google**
- `twoFactor` wie entschieden; TOTP und Backup-Codes sind abgeschaltet
- Google verknüpfen, trennen und damit anmelden; `GET /internal/v1/sign-in-methods` (`anonymous`) sagt, ob Google verknüpft ist
- Frische Anmeldung für alle sensiblen Aktionen
- Tests: mit und ohne Code, vertrautes Gerät, falscher und abgelaufener Code; Google mit fremdem Account, mit gleicher E-Mail ohne Verknüpfung und mit alter Session (Google über MockAgent)
- Umgesetzt:
  - Eingeschaltet wird der zweite Faktor über `/two-factor/enable` mit Passwort; better-auth schaltet Codes per Mail dabei sofort ein. Codes gibt es nur während der Anmeldung (`ALREADY_SIGNED_IN` sonst), weil better-auth mit einer bestätigten Code-Mail den Faktor sonst ohne Passwort einschalten würde
  - Code-Mails zählen pro Empfänger zu den 10 Mails pro Stunde, aber nicht zum Abstand von 60 s; neu senden geht nach 30 s
  - Frisch (höchstens 1 Stunde) muss die Anmeldung sein für: Passwort ändern, zweiten Faktor ein- und ausschalten, Google verknüpfen und trennen. Sonst `403 SESSION_NOT_FRESH`. Abgelehnte Versuche stehen nicht im Audit-Log, weil nichts versucht wurde
  - Magic Link und Google verlangen keinen Code, wie entschieden
  - Trennen geht nur für Google, nie für das Passwort, auch wenn der Client anderes schickt
  - Von Google werden keine Tokens gespeichert, nur die Konto-ID. Die Google-Adresse für die Kontoseite („janne@example.com" im Design) kennt das API damit nicht; die Zeile zeigt nur „Verknüpft"
  - `/me` sagt bei `google`: `null` ohne Google-Client in der Env, sonst wann verknüpft (`linkedAt`, `null` wenn nicht). `GET /internal/v1/sign-in-methods` sagt `google: true` nur, wenn konfiguriert und verknüpft
  - Das Audit läuft als eigenes Plugin nach allen anderen, damit es sieht, ob nach dem Passwort noch ein Code fehlt

**A9 – Alerts und Wartung**
- Queue `alerts`: Regeln aus der Tabelle oben, dedupliziert und gedrosselt in Redis, Versand über A2
- Erkennung neuer Geräte über den Geräte-Cookie
- Queue `maintenance` mit täglichem Job für den Ablauf des Graph-Secrets
- `pnpm --filter api user:recover` wie entschieden, mit Audit-Eintrag; `--email` für eine neue Adresse
- Tests: jede Regel, Drosselung, neues und bekanntes Gerät
- Umgesetzt:
  - Das API reicht passende Audit-Ereignisse an die Queue `alerts`; der Worker wendet die Regeln an, drosselt in Redis und stellt die Mail in die Mail-Queue. So gelten für Alerts dieselben Wiederholungen wie für jede Mail
  - Eine Anmeldung von einem neuen Gerät steht als `sign_in.new_device` im Audit-Log, statt als `sign_in`. Das Geräte-Cookie setzt der Proxy, weil better-auth Cookies aus Hooks bei Weiterleitungen verwirft (Google, Magic Link mit `callbackURL`)
  - Erfolg einer Anmeldung erkennt das Audit an der neuen Session; eine Weiterleitung nach erfolgreicher Anmeldung zählte vorher als Fehlschlag
  - Fehlversuche zählen alle Wege: Passwort, Code, Magic Link, Google
  - Alerts zu Jobs gibt es nicht für die Queues `mail` und `alerts`, weil sie auf demselben Weg verschickt würden
  - Zeiten in Alerts stehen in Berliner Zeit
  - `user:recover` macht zusätzlich offene Links, Codes und vertraute Geräte ungültig und setzt die Grenzen pro Empfänger zurück, damit die Mail an eine neue Adresse sofort rausgeht
  - Ein Alert zu `user.recovered` gibt es nicht; wer das Skript ausführt, hat ohnehin Zugang zum Server

**A10 – Flow-Test**
- Vom Setup über Verifizierung, Passwort mit Code, Magic Link und Reset bis zum Alert, in beiden Sprachen; Mails aus einem Test-Transport
- `openapi:export` und beide Clients aktuell
- Umgesetzt: `test/flow.test.ts` mit API und Worker wie in Produktion (`test/helpers/stack.ts`). Zwei Browser, Laptop und Telefon, holen Links und Codes aus den gerenderten Mails. Geprüft werden auch das Audit-Log am Ende, Sprache und Anrede jeder Mail und dass kein Passwort, Code, Token oder keine Adresse im Log steht

### Dashboard (`apps/dashboard`, `D`)

**D1 – Auth-Client, Guards, Formulare**
- Client von better-auth mit abgebildeten Fehlercodes; `/me` über den generierten Client
- Layouts für Seiten ohne Shell und für die App; Guards führen zum Setup, zur Anmeldung und zurück zur gewünschten Seite. `returnTo` akzeptiert nur eigene Pfade
- TanStack Form mit Feldern aus shadcn; Feldfehler aus `issues`
- Die Sprache des Nutzers löst die des Browsers ab
- Umgesetzt, mit zwei Verschiebungen:
  - Die Anmeldung mit Passwort und Code (`/sign-in`, `/sign-in/code`) kommt schon mit D1, damit Guards und `returnTo` echt geprüft sind. D2 bringt den Rest: Setup, Magic Link, Bestätigung, Reset, „Prüfe dein Postfach", abgelaufener Link, Google
  - Aus E1 vorgezogen: Das Projekt `setup` richtet den Nutzer über das API ein (Setup-Code aus dem Log, Bestätigung über Mailpit) und meldet sich auf der Seite an; die Geräte-Projekte laufen damit angemeldet. Der Worker läuft als weiterer `webServer`, das E2E-API vertraut `X-Forwarded-For`, und jeder Test, der sich anmeldet, hat eine eigene IP. Playwright setzt den Header ohne CORS-Preflight. Tests, die den Nutzer ändern, laufen im Projekt `user` nacheinander. E1 stellt `setup` auf die Oberfläche um
  - Der Setup-Code steht im Log jetzt als Warnung, damit er auch mit `LOG_LEVEL=warn` erscheint
  - Die Code-Seite nennt die Adresse nicht („an deine E-Mail-Adresse" statt „an ja•••@example.com"): better-auth sagt nach dem Passwort nicht, wohin der Code geht

**D2 – Setup und Anmeldung**
- Setup, Anmeldung, Code, Magic Link, Bestätigung, Passwort vergessen und zurücksetzen
- Countdown aus `Retry-After`; Google nur, wenn verknüpft
- Autofill: `autocomplete` für Username, Passwort und `one-time-code`
- Umgesetzt:
  - Seiten: `/setup` (zwei Schritte), `/check-mail`, `/request-link`, `/magic-link`, `/verify-email`, `/reset-password`, `/link-expired`; die Anmeldung bekommt Magic Link, Google (nur wenn verknüpft) und „Passwort vergessen?". Eine Adresse aus dem Anmeldefeld wird mitgenommen, über den History-State, nie in der URL
  - Tokens aus Mails werden beim Öffnen aus der Adresszeile entfernt; ohne Token geht es zu „Link abgelaufen". Der Magic Link meldet erst mit dem Klick an
  - „E-Mail bestätigen" meldet danach mit demselben Passwort an; die Adresse dafür liest das Dashboard aus dem signierten Token
  - Neu gegenüber dem Design: „Link anfordern" gibt es auch für die Bestätigung, damit „Link abgelaufen" bei jedem Link zu einem Formular führt
  - Kommt Google mit `?error=` zurück, nennt die Anmeldung den Grund: nicht verknüpft oder fehlgeschlagen
  - Aus E1 vorgezogen: Das Projekt `setup` richtet den Nutzer jetzt über die Seiten ein und prüft dabei jede in vier Geräten und beiden Themes. Magic Link und neues Passwort laufen als Abläufe im Projekt `user`, mit den Seiten in allen Geräten; dieses Projekt läuft jetzt mit einem Worker

**D3 – Kontoseite**
- `/account` mit Profil und Sprache, Passwort, zweitem Faktor, Google, Sessions und Abmelden; „Darstellung" zieht von der Übersicht hierher
- Bei `session_not_fresh` erklärt ein Dialog die neue Anmeldung und führt zurück
- Übersicht: Hinweis, solange der zweite Faktor aus ist
- Umgesetzt:
  - `/account` mit den Cards Profil (Name, Sprache; Username und Adresse nur lesbar), Anmeldung (Passwort, Code per E-Mail, Google), Sessions und Darstellung; „Abmelden" steht im Kopf der Seite. Die Einträge „Konto" in Sidebar und unterer Leiste führen hierher
  - Passwort ändern, Code an- und ausschalten, Google verknüpfen und trennen prüfen vorher, ob die Anmeldung frisch ist. Ist sie älter als eine Stunde, erklärt ein Dialog die neue Anmeldung und führt mit `returnTo` zurück; antwortet das API trotzdem `session_not_fresh`, erscheint derselbe Dialog
  - Sessions: eine beenden oder alle anderen nach einer Rückfrage. Die eigene ist als „Dieses Gerät" markiert und lässt sich nur über „Abmelden" beenden
  - Die Google-Zeile nennt das Datum der Verknüpfung, nicht die Google-Adresse: Tokens werden nicht gespeichert, die Adresse kennt das API deshalb nicht
  - Die Übersicht zeigt den Hinweis zum zweiten Faktor mit einem Link zur Kontoseite; „Darstellung" wählt nur noch das Theme, als Tabs wie im Design
  - API: `get-session` hat kein Rate-Limit mehr. Es verrät nichts und jede Seite des Dashboards fragt es ab; mit 60 pro Minute landete ein schnelles Durchklicken auf der Fehlerseite
  - E2E: Zweiter Faktor und Sprache werden jetzt über die Kontoseite umgestellt. Profil, Sessions, Passwort und der Dialog zur frischen Anmeldung laufen im Projekt `user`, die Dialoge in allen Geräten und beiden Themes

**D4 – Audit-Log**
- `/audit-log` mit Filter und „Mehr laden", in der Sidebar unter Einstellungen; auf iPhone und iPad über die Kontoseite erreichbar
- Umgesetzt:
  - Ab dem MacBook eine Tabelle, darunter eine Liste in einer Card. Fehlgeschlagenes trägt einen eigenen Titel („Anmeldung fehlgeschlagen") und das Badge „Fehler"; was der Server selbst tut, etwa die Wiederherstellung per Skript, steht mit dem Gerät „Server"
  - Ereignis und Ergebnis stehen als `?type=` und `?outcome=` in der Adresse; unbekannte Werte fallen weg. „Mehr laden" holt die nächsten 50 über `before`
  - Auf iPhone und iPad führt ein Button im Kopf der Kontoseite hierher, und „Konto" in der unteren Leiste bleibt markiert
  - Das Dashboard listet alle Ereignisse des API in einem `Record`; ein neues lässt die Typprüfung scheitern, bis es Texte hat
  - E2E: Weg über Sidebar oder Kontoseite, Filter in der Adresse und nach einem Reload, „Mehr laden" mit einem Eintrag pro Seite gegen das echte API; die Seite in `tests/visual.spec.ts`

### E2E (`apps/e2e`, `E`)

**E1 – Angemeldete Tests**
- Ein Projekt `setup` läuft vor allen anderen: Es liest den Setup-Code aus dem Log des API, richtet den Nutzer über die Oberfläche ein und speichert die Session. Die Setup-Seiten prüft es dabei in allen vier Geräten, weil sie danach geschlossen sind
- Der Worker läuft als weiterer `webServer`
- Eigene Client-IP pro Test über `X-Forwarded-For` (E2E mit `TRUST_PROXY=true`), damit die Rate-Limits an bleiben. Zu prüfen: ob Playwright den Header ohne CORS-Preflight setzt

**E2 – Flows**
- Passwort mit Code, Magic Link, Passwort zurücksetzen und Session beenden über die Mailpit-API. Es gibt nur einen Nutzer, deshalb laufen diese Tests nacheinander und nach den übrigen
- Alle neuen Seiten in `tests/visual.spec.ts`, in vier Geräten und beiden Themes
- Google wird von Hand mit dem DEV-Client geprüft

## Reihenfolge

```
X1 ───────────────────────────▶ D2 ─▶ D3 ─▶ D4 ─▶ E2
A1 ─▶ A2 ─▶ A5 ─▶ A6 ─▶ A7 ─▶ A8 ─▶ A9 ─▶ A10 ──┘
      ├──▶ A3        └──▶ D1 ──▶ D2 ─▶ E1
      └──▶ A4 (vor A5)
```

Sobald `GET /internal/v1/status` eine Session verlangt (A6), braucht der vorhandene E2E-Test des Dashboards eine Anmeldung. Die Umstellung der Route wird deshalb zusammen mit E1 committet, damit `develop` grün bleibt.

## Fertig, wenn

- [ ] Eine frische Installation lässt sich mit dem Code aus dem Log einrichten, danach ist das Setup geschlossen
- [ ] Anmeldung mit Passwort (mit und ohne Code), Magic Link und Google funktioniert; kein Weg legt einen zweiten Nutzer an
- [ ] Ein Magic Link übersteht den Vorab-Aufruf durch einen Link-Scanner
- [ ] Passwort zurücksetzen beendet alle Sessions; eine einzelne Session lässt sich beenden
- [ ] Sensible Aktionen verlangen eine frische Anmeldung
- [ ] Jede Mail kommt in DE und EN in Mailpit an, in Hell und Dunkel und auf dem Smartphone lesbar
- [ ] Der Graph-Transport ist gegen MockAgent getestet
- [ ] Das Audit-Log zeigt jedes Ereignis der Phase; jede Alert-Regel löst genau einmal aus
- [ ] In Logs, Audit-Log und Redis bleiben keine Passwörter, Codes oder Tokens im Klartext zurück; Ausnahme sind Mail-Jobs, bis sie zugestellt oder endgültig gescheitert sind
- [ ] Jede Route antwortet `anonymous` und `user` wie deklariert
- [ ] `pnpm check` und `pnpm e2e` sind grün, in vier Geräten, beiden Themes und beiden Sprachen
- [ ] Jeder Slice wurde geprüft und auf `develop` committet; ein PR von `develop` nach `main` ist offen

## Von dir benötigt

- **Vor D2:** Freigabe der Designs aus X1
- **Vor A8:** Google-OAuth-Client für DEV (Typ Webanwendung) mit der Redirect-URI `http://127.0.0.1:4110/internal/v1/auth/callback/google`. Client-ID und Secret kommen in `apps/api/environments/.env.development`, nicht ins Repo

Nicht nötig in dieser Phase: Entra-App, Apple-Account und DNS (Phase 6).
