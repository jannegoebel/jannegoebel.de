# Phase 5 – Module

Ziel: Alle Seiten mit eigener Logik stehen auf der Website und werden im Dashboard gepflegt: Home, Lebenslauf, Kontakt, Profilbilder, Rechtstexte, Jannegram, Quiz und Song of the Day. Danach kann v2.1 alles, was v2 kann; es fehlt nur noch der Go-live. Siehe [plan.md](../plan.md#5--module), [app.md](../app.md#module), [ADR 0001](../adr/0001-ein-nutzer-reines-replacement.md) und [ADR 0005](../adr/0005-uebersetzung-pro-feld.md).

Grundlage sind Uploads mit Varianten aus [Phase 2](./2-uploads-media.md), Navigation, Auflösen und Purge aus [Phase 3](./3-collections-pages.md) sowie Markdown-Feld, Autosave und Versionsliste aus [Phase 4](./4-page-editor.md). Connector, Spotify-Anbindung und Photon-Suche folgen den Vorlagen aus holzhacker.

**Stand:** geplant und am 26.12.2026 mit dir entschieden. Die Designs für Teil 1 sind freigegeben.

## Zuschnitt

Die Phase ist größer als jede davor. Sie wird deshalb in drei Teilen gebaut, jeder mit eigenem E2E-Ablauf und eigenem PR nach `main`:

| Teil | Inhalt | Wartet auf |
| --- | --- | --- |
| **1 – Inhalte** | Grundlage der Module, Home, Lebenslauf, Kontakt, Profilbilder, Rechtstexte | Designs am 26.12.2026 freigegeben |
| **2 – Jannegram und Quiz** | Ortssuche, Globus, Quizfragen mit Import, Quizshow | Freigabe der Designs aus X2 (Teil 2) und X3 |
| **3 – Song of the Day** | Connector, Spotify, Playlists, Reminder, Song-Karte | Spotify-App |

## Entscheidungen dieser Phase

### Gemeinsames

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Speichern | Einträge der Module (Station, Kontaktmethode, Profilbild, Landmark, Quizfrage, Song) haben **keinen Entwurf**: „Speichern“ prüft beide Sprachen und alle Pflichtfelder und gilt sofort auf der Website. Nur Rechtstexte haben Entwurf und Versionen | Wie v2. Ein Eintrag ist ein kurzes Formular; Entwurf und Versionen pro Eintrag wären mehr Bedienung als Nutzen |
| Ungespeichertes | Verlassen mit offenen Änderungen fragt nach, ohne Sicherung im Browser | Wie bei Vorlagen |
| Gleichzeitiges Bearbeiten | Keine `revision` bei Einträgen, das letzte Speichern gilt. Rechtstexte haben eine | Wie bei Vorlagen; bei einem Nutzer genügt das |
| Module auf der Website | Feste Ansichten in `apps/web/src/views/`, erkannt über `MODULES`. Ausgeblendete Module liefern 404 und fehlen in Sitemap und `hreflang`; das Quiz ist erreichbar, aber `noindex` und nicht in der Sitemap | [app.md](../app.md#navigation) |
| Purge | Jede schreibende Route der Module trägt `purgesWebsite: true` | Besteht seit Phase 3 |
| Audit | Löschen, Import, Veröffentlichen eines Rechtstexts und alles am Connector werden protokolliert; Anlegen und Ändern nicht | Dieselbe Grenze wie bei Pages |
| Sidebar | Der Bereich „Module“ bekommt seine Ziele, dazu „Profilbilder“; „Einstellungen“ bekommt „Connectors“. Unter `md` öffnet „Module“ eine Liste wie „Inhalte“ | Heute Platzhalter in `navigation.ts` |
| Persönliche Daten | Geburtsdatum, Anschrift, Rechtstexte und Quizfragen stehen nie im Repo, auch nicht in Docs, Seeds oder Tests | [ADR 0007](../adr/0007-oeffentliches-repo-ssh-deploy.md): Das Repo ist öffentlich |

### Home, Lebenslauf, Kontakt, Profilbilder

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Home | Text wie v2. Das Alter rechnet die Website in Berliner Zeit aus `BIRTH_DATE`; heute steht es als Text in `i18n/de.json`. „Janne“ verlinkt versteckt zum Quiz | Als Text wäre es nach jedem Geburtstag falsch |
| Station (`resume entry`) | Art (`education`, `profession`, `hobby`), Organisation mit Link und Logo, Titel (`Localized`, optional), Tags, Beginn, optionales Ende nach dem Beginn; monatsgenau | Wie v2 |
| Zeitachse | Zwei Achsen, Balken nach Monaten, vorausgewählt ist der jeweils neueste Eintrag. Stationen, die sich überschneiden, liegen in eigenen Spuren nebeneinander. Im HTML steht eine geordnete Liste aller Stationen; das Auswählen ergänzt ein kleines Skript | Ohne JavaScript und für Suchmaschinen steht alles da; eine React Island braucht es nicht. In v2 verdeckt bei einer Überschneidung ein Balken den anderen |
| Kontaktmethode | Typ, Label, URL (`https:`, `mailto:`, `tel:`), Icon, Reihenfolge per Drag-and-drop. `sameAs` enthält nur `https:`-Links | Eine Mail-Adresse ist kein Profil |
| Icons | `{ set, name }` mit den Sätzen `simple-icons` und `lucide`. Der Picker sucht über das API (`GET /icons?search=`), das SVG löst das API auf und liefert es als geprüfte Pfaddaten | Die rund 3.500 Icons von Simple Icons gehören weder ins Bundle des Dashboards noch in das der Website |
| LinkedIn | Ein dritter Satz `custom` im Code, zunächst nur mit `linkedin` | Simple Icons enthält LinkedIn in der aktuellen Version 16 nicht mehr, Lucide hat keine Markenzeichen. v2 zeigt LinkedIn auf der Kontaktseite. Ändert [app.md](../app.md#module) |
| Profilbilder | Eigene Sammlung ohne Reihenfolge, neueste zuerst; ein Bild gilt, sobald es verarbeitet ist. Zweck `profile-image` (rund gezeigt, mittig zugeschnitten, Breiten 160–960). Der Alt-Text steht fest im Code | Bei einer zufälligen Auswahl hätte eine Reihenfolge keine Wirkung. Alle Bilder zeigen dieselbe Person. Ändert [app.md](../app.md#module) |
| Zufall | Die Kontaktseite wählt bei jedem Aufruf ein Bild auf dem Server. Der Sidebar-Kopf im Dashboard wählt eins pro Laden der App; ohne Bilder bleibt `avatar-mark-mono.png` | Auf dem Server springt beim Laden nichts um. Das Logo soll nicht bei jedem Seitenwechsel wechseln |
| Logos | Zweck `logo` mit kleinen Breiten, ohne OG-Bild | Ein Logo braucht keine 3840 Pixel |

### Rechtstexte

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Umfang | Genau zwei Einträge, `imprint` und `privacy`, nicht löschbar | [CONTEXT.md](../CONTEXT.md) |
| Inhalt | Markdown pro Sprache ohne Bilder; Titel fest im Code | Rechtstexte bestehen aus Text |
| Bearbeiten | Markdown-Feld und Autosave aus Phase 4, die Vorschau daneben | `createAutosave` ist schon unabhängig von Pages |
| Veröffentlichen | Fragt nach dem **Stand-Datum** (vorbelegt mit heute) und legt eine unveränderliche Version an. Ein Datum vor dem der letzten Version ist nicht erlaubt | Die Reihenfolge der Fassungen bleibt eindeutig |
| Versionen | **Alle** bleiben, anders als die 20 bei Pages; ansehen und als Entwurf wiederherstellen wie dort | Man muss belegen können, was wann galt |
| Vor der ersten Version | Der Link im Footer fehlt, die Seite antwortet 404, die Übersicht des Dashboards weist darauf hin | Ein toter Link nützt niemandem; der Go-live prüft beide Seiten |
| Texte | Ich schreibe einen Entwurf der Datenschutzerklärung in DE und EN zu dem, was die App wirklich tut, und übernehme das Impressum aus v2. Beides liegt außerhalb des Repos und wird im Dashboard eingefügt. **Du prüfst sie rechtlich** | Kein Ersatz für Rechtsberatung |

Beim Impressum ist zu klären, welche Vorschrift die Überschrift nennt: v2 nennt § 18 Abs. 1 MStV, das Design § 5 DDG. [§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html) gilt für geschäftsmäßige, in der Regel gegen Entgelt angebotene Dienste. Weil der Text Inhalt ist und nicht Code, hält das keinen Slice auf.

### Jannegram

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Landmark (`landmark`) | Name des Orts (`Localized`), **Location**, optionales Datum, Tags, ein bis viele Bilder mit Alt-Text (`Localized`) und Reihenfolge | Wie v2, dazu die Alt-Texte |
| Ortssuche | Photon über das API: ab 3 Zeichen, gedrosselt, Antworten mit gehashter Anfrage 24 Stunden in Redis. Fällt Photon aus, lassen sich Name und Koordinaten von Hand eingeben | Der öffentliche Server ist für [gelegentliche Suchen](https://github.com/komoot/photon) gedacht und ohne Garantie |
| Ort ohne Stadt | In der `Location` sind nur `label` und `coordinates` Pflicht | Berge, Seen und Strände haben keine Stadt. holzhacker verwirft solche Treffer |
| Globus | **three.js direkt**, ohne `@react-three/fiber` und `drei` | Gemessen am 26.12.2026 (esbuild, minifiziert, gzip, ohne React): 142 kB statt 258 kB, bei einer Kugel und ein paar Markern |
| Laden | Island mit `client:load`, three.js erst danach. Textur als WebP in zwei Größen (2048 und 4096 Pixel) statt 1,9 MB JPEG: Die kleine steht schnell da, die große ersetzt sie. Gezeichnet wird nur, solange sich etwas bewegt, `dpr` höchstens 2, im Hintergrund gar nicht | [app.md](../app.md#module), Akku |
| Bedienung | Wie in v2 steht der Globus **zur Hälfte auf dem unteren Rand**, die obere Hälfte ist für den geöffneten Ort frei. Die Seite scrollt nicht. Ziehen dreht in jede Richtung, zwei Finger oder das Mausrad zoomen. Getippt wird auf den nächsten Marker im Umkreis von 22 px; Marker, die sich überlagern, werden einer mit Anzahl | S1: Auf einer Seite, die scrollt, kommen sich Drehen und Scrollen auf dem iPhone in die Quere |
| Landmark öffnen | Popup in der freien oberen Hälfte, auf allen Geräten, mit einem Bild und Pfeilen wie in v2; der Globus dreht den Ort in die Mitte der Kuppel; Bilder groß in der Lightbox aus Phase 3. In der Adresse steht `?place=<id>` | „Zurück“ schließt, und ein Ort lässt sich teilen |
| Ohne WebGL und mit Tastatur | „Orte“ blendet die Liste aller Landmarks ein, die als HTML mit Links schon in der Seite steht: ab `lg` links neben dem Globus, darunter in der freien Hälfte. Ein Klick zentriert den Ort auf dem Globus und öffnet das Popup. Ohne WebGL oder JavaScript ist die Liste die Seite. Der Canvas selbst ist für Screenreader ausgeblendet | Ein Canvas ist weder lesbar noch durchsuchbar. Eine Liste ersetzt beides |
| Bewegung | Der Globus dreht sich nicht von selbst, wie in v2. Die Marker pulsieren in CSS über dem Canvas; bei `prefers-reduced-motion` stehen sie still, und Sprünge zu einem Ort sind sofort | Von selbst gedreht wandern die Orte aus der sichtbaren Hälfte. Ein Puls im Canvas würde ihn ständig neu zeichnen |
| Quelle der Textur | [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), Dezember 2004, ohne Relief. In der untersten Zeile steht klein und gedämpft immer „NASA Earth Observatory“ | Die Datei aus v2 ist Byte für Byte die der NASA. Die NASA bittet um genau diese Nennung; ihre [Regeln](https://www.nasa.gov/nasa-brand-center/images-and-media/) erlauben Websites, solange nichts nach einer Empfehlung der NASA aussieht |

### Quiz: Spielregeln

„Wer hat gefragt?“ wird eine Quizshow. Das Spiel läuft im Browser, das API liefert nur Fragen.

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Runde | 15 Fragen mit je vier Antworten A–D. Wer alle schafft, gewinnt | Wie v2 |
| Stufen | Level 1–15, ohne Gewinnleiter; am Ende steht das erreichte Level | Wie v2 |
| Sicherheitsstufen | Level 5 und 10. Falsch geantwortet fällt man auf die letzte geschaffte zurück, davor auf Level 0 | Vorher fragt man sich, ob man es riskiert |
| Aufhören | Jederzeit vor dem Einloggen, mit Rückfrage; das zuletzt geschaffte Level bleibt | Ohne Aufhören hätten Sicherheitsstufen keine Bedeutung |
| Antworten | Zwei Schritte: auswählen (änderbar), dann **„Einloggen“**. Danach ist sie endgültig | Der Kern jeder Quizshow, und auf dem Telefon kostet ein Fehltipp nicht die Runde |
| Auflösung | Nach dem Einloggen 2,5 Sekunden Spannung, dann die richtige Antwort; weiter geht es mit „Weiter“ | v2 springt nach 2 Sekunden von selbst weiter, da liest niemand die Auflösung |
| Zeitlimit | Keins | Niemand hat gefragt, also hat es auch niemand eilig. Ein Limit wäre zudem eine Hürde bei der Barrierefreiheit |
| Schwierigkeit | Keine; die 15 Fragen werden zufällig gezogen | Wie v2, und nichts zusätzlich zu pflegen |
| Arten | `normal` mit **genau einer** richtigen Antwort, `obligatory` mit vier richtigen | v2 erlaubt bei `normal` auch null richtige; so eine Frage verliert man immer |
| Joker | Vier, jeder einmal pro Runde, mehrere pro Frage erlaubt, nur vor dem Einloggen. Ergebnisse verschwinden mit der Frage | v2 zeigt sie bei der nächsten Frage weiter an |
| Zu wenige Fragen | Unter 15 Fragen zeigt die Seite „Hier ist noch nichts.“ statt eines Spiels | Der Text, den die Website für leere Seiten schon hat |

Die Joker beziehen sich auf die noch wählbaren Antworten. Die Werte sind Startwerte und stehen an einer Stelle im Code:

| Joker | Wirkung | Liegt richtig |
| --- | --- | --- |
| **50:50** | Streicht zwei falsche Antworten; bei `obligatory` zwei beliebige | – |
| **Publikum** | Prozente an jeder Antwort; in so vielen Runden liegt die richtige Antwort vorn. In v2 sind die Zahlen reiner Zufall | 75 % |
| **Telefon** | Der Buchstabe einer Antwort am Knopf des Jokers | 60 % |
| **Experte** | Wie das Telefon, ohne Spruch wie in v2 | 80 % |

Bei `obligatory` ist jede Antwort richtig: Publikum, Telefon und Experte wählen beliebig, ohne die Art der Frage zu verraten.

Ablauf als Zustände, mehr gibt es nicht:

```
intro ─▶ question ─▶ locked ─▶ revealed ─▶ question …
             │                     │
             └── aufhören ─────────┴──▶ over (gewonnen · aufgehört · verloren)
```

### Quiz: Technik

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Spiellogik | Reine Funktionen ohne React und ohne zod in `@jg/content/quiz`, Zufall wird hineingereicht | Jede Regel lässt sich mit festem Zufall testen |
| Richtige Antworten | Gehen mit den 15 Fragen in den Browser, wie in v2 | Es gibt weder Preise noch Rangliste. Prüfen auf dem Server bräuchte Sitzungen, Ablauf und Drosselung |
| Neue Runde | Die Website holt alle Fragen vom Public-API (gecacht, Purge beim Speichern) und zieht daraus eine Runde. „Nochmal“ lädt über `/quiz/round?lang=` ohne Cache und ohne Neuladen; Fragen der letzten Runde kommen möglichst nicht wieder | Kein Aufruf des API pro Runde |
| Tastatur | Antworten sind eine Radio-Gruppe; dazu `A`–`D` oder `1`–`4` zum Auswählen, Enter auf „Einloggen“ | |
| Screenreader | Frage, Stufe, Ergebnis eines Jokers und Auflösung werden angesagt, der Fokus folgt der neuen Frage. Richtig und falsch tragen Haken und Kreuz mit Text für Screenreader, nicht nur Farbe | |
| `prefers-reduced-motion` | Keine Funken und Einblendungen, die Spannung dauert eine halbe Sekunde | |
| Ton | Keiner | v2 hat auch keinen |
| Logo | `quiz-logo.png` (1,6 MB) als WebP in passenden Breiten, dazu eine englische Fassung | Das Wortspiel steht nur im Logo |

### Quiz: Import und Export

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Format | CSV mit `kind;correct;question_de;question_en;a_de;a_en;…;d_de;d_en`; `correct` ist `a`–`d` oder `all`. JSON mit denselben Angaben als Liste von Objekten. | Lässt sich in Excel und Numbers bearbeiten |
| Lesen | Trennzeichen Komma, Semikolon oder Tab wird erkannt, ebenso UTF-8 mit BOM; geschrieben wird mit Semikolon und BOM | Deutsches Excel öffnet die Datei sonst in einer Spalte oder mit kaputten Umlauten |
| Prüfung | Ein Parser in `@jg/content`, aufgerufen vom API. Die Vorschau speichert nichts; die Übernahme schickt dieselbe Datei und prüft noch einmal. Höchstens 8 MB und 2.000 Fragen; mehr nimmt auch das Quiz selbst nicht auf | Kein Zwischenstand auf dem Server; jeder Export lässt sich wieder importieren |
| Fehler | Fehlerhafte Zeilen werden mit Zeilennummer und Grund gezeigt und nie übernommen, die gültigen in einer Transaktion | `ImportPreview` im Design |
| Duplikat | Gleiche deutsche **oder** englische Frage, ohne Rücksicht auf Groß- und Kleinschreibung, Satzzeichen und mehrfache Leerzeichen; auch innerhalb der Datei | |
| Modus | *Ergänzen* überspringt Duplikate. *Ersetzen* löscht alle vorhandenen Fragen, fragt nach und nennt ihre Anzahl; mit null gültigen Zeilen geht es nicht | |

### Song of the Day

Spotify hat 2026 seine Regeln geändert ([Februar](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security), [Policy ab 7.1.2027](https://developer.spotify.com/policy)). Das prägt diesen Teil stärker als v2:

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Kein eigener Tab | Song of the Day ist ein Modul ohne Seite: die Karte auf Home und die Playlists bei Spotify | So ist es in v2; [app.md](../app.md#scope-v210) führte es als Modul-Tab |
| Welcher Song | Der letzte **bis gestern** (Berliner Zeit), mit seinem Datum. Der heutige erscheint um Mitternacht; dann leert ein Job den Cache der Website. Die Karte fehlt nur, solange es keinen gibt | Wie v2. Das Design zeigt den heutigen und wird angepasst |
| Song (`song`) | Ein Song pro Tag (Berliner Zeit), auch nachträglich; nicht in der Zukunft. Dauerhaft gespeichert werden nur **Datum und Track-ID** | Die [Developer Terms](https://developer.spotify.com/terms) verbieten es, Spotify-Inhalte unbegrenzt zu speichern |
| Titel, Interpret, Album, Cover | Kommen von Spotify und liegen nur in Redis: nach 24 Stunden wird neu geladen, nach 7 Tagen gelöscht. Der Verlauf im Dashboard liest sie seitenweise aus der Playlist des Jahres; `GET /tracks` für mehrere IDs gibt es nicht mehr | Ein Ausfall von Spotify bis zu einer Woche ist auf der Website nicht zu sehen. Fehlen die Angaben, bleibt die Karte weg |
| Cover | Das API lädt es und die Website liefert es unter der eigenen Domain aus, unverändert und nur für den gezeigten Song | Direkt geladen ginge die IP jedes Besuchers an Spotify ([Keine Drittanbieter-Inhalte](../app.md#website)). Ob die Terms das Durchreichen decken, sagen sie nicht ausdrücklich; erlaubt ist vorübergehendes Zwischenspeichern für die Leistung der App |
| Song-Karte | Cover ohne Schleier, Unschärfe, Zuschnitt oder Animation, Ecken 4 px (8 px auf großen Geräten). Das Spotify-Zeichen steht **dauerhaft neben** dem Cover, in Schwarz auf `accent`, nur als Icon, mindestens 21 px groß und mit der halben eigenen Höhe Abstand zu Text und Cover. Daneben „Auf Spotify hören“ / „Listen on Spotify“. Die ganze Karte verlinkt auf den Song | [Design Guidelines](https://developer.spotify.com/documentation/design). Der entworfene Hover mit unscharfem Schleier und Zeichen auf dem Cover ist dort ausdrücklich verboten, und als Link-Text nennen sie nur „Open Spotify“, „Play on Spotify“ und „Listen on Spotify“. Das volle Logo bräuchte 70 px und passt nicht neben den Text |
| Quiz und Spotify | Das Quiz nutzt nie Spotify-Inhalte | Die Policy verbietet Spiele und Quizze mit der Plattform |
| Connector | `connectors` aus holzhacker: Client-ID und Secret im Dashboard, AES-256-GCM mit `CONNECTOR_KEYS`, Status `disconnected`, `connected`, `error`; Skript zum Neuverschlüsseln. „Trennen“ löscht Tokens und zwischengespeicherte Angaben sofort | [app.md](../app.md#api); Spotify verlangt das Löschen binnen 5 Tagen |
| OAuth | Redirect auf das Dashboard (`/settings/connectors/spotify`), `state` 10 Minuten, einmalig und an die Session gebunden, Scope nur `playlist-modify-public`. Lokal `http://127.0.0.1:5110/…` | `localhost` lässt Spotify nicht zu |
| Playlist | Eine pro Jahr, `SongsOfTheDay<Jahr>`, ID in der Datenbank; neueste Songs oben. Ist sie gelöscht oder das Konto gewechselt, entsteht eine neue | Befund 1 in [analyse.md](../analyse.md): v2 sucht sie nach Namen |
| Sync | Queue `connectors`: 30 Sekunden nach der letzten Änderung und jede Nacht wird die ganze Playlist ersetzt (`PUT /playlists/{id}/items`, ab 101 Songs weiter mit `POST`). Speichern und Löschen im Dashboard warten nie darauf; daneben steht der Stand des Syncs | MongoDB ist die Quelle der Wahrheit |
| Grenzen von Spotify | `429` ohne `QUOTA_EXCEEDED` wartet `Retry-After` ab, höchstens fünf Versuche. Bei `QUOTA_EXCEEDED` ruht der Job bis dahin; das Dashboard sagt, dass die Suche gerade nicht geht | [Quotas & Rate Limits](https://developer.spotify.com/personal/documentation/web-api/concepts/rate-limits-personal). Suche: höchstens 10 Treffer pro Anfrage |
| Reminder | 16, 20 und 22 Uhr Berliner Zeit, nur wenn für heute noch kein Song da ist und Spotify verbunden ist | [app.md](../app.md#module) |
| Link im Reminder | Führt auf „Song wählen“. Wer angemeldet ist, landet direkt dort, sonst genügt ein Klick. Der Magic Link gilt einmal und **bis Mitternacht** statt 15 Minuten | Die Mail von 16 Uhr liest man oft erst am Abend. Das Postfach ist ohnehin die Vertrauensbasis ([app.md](../app.md#authentifizierung)) |
| Autorisierung verloren | Alert „Connector ohne gültige Autorisierung“, einmal, bis er wieder verbunden ist | [app.md](../app.md#logging-audit-alerting) |
| Tests | Nur erfundene Songs, Cover und IDs | Die Terms verbieten, Spotify-Inhalte in KI-Werkzeuge zu geben |

### Nicht in dieser Phase

Rangliste und gespeicherte Spielstände, Ton im Quiz, KI-Fragen, Karte auf dem Smartphone, Datum und Ort aus den Fotos lesen, Tracks und Reisen in Jannegram, Song-Archiv auf der Website, Abspielen von Musik, weitere Connectors, Herz-Link zur Date-App, eigene Icons hochladen, Übernahme der Daten aus v2 (Phase 6).

### Routen

| Route (`/internal/v1`) | Zweck |
| --- | --- |
| `/resume`, `/contact-methods`, `/profile-images`, `/landmarks`, `/quiz/questions` | Liste, Anlegen, Ändern, Löschen (Profilbilder ohne Ändern); Kontaktmethoden dazu `PUT …/order` mit allen IDs. `PUT` ersetzt den ganzen Eintrag |
| `GET /icons?search=` | Höchstens 24 Icons pro Satz; unter zwei Zeichen die vorgeschlagenen |
| `GET /legal-pages`, `GET /legal-pages/{key}`, `PUT …/draft`, `POST …/publish`, `POST …/discard`, `GET …/versions`, `GET …/versions/{id}`, `POST …/versions/{id}/restore` | Wie bei Pages; `publish` nimmt `{ revision, effectiveDate }` |
| `GET /locations?search=` | Photon-Suche |
| `POST /quiz/import/preview`, `POST /quiz/import`, `GET /quiz/export?format=` | Import und Export |
| `GET /songs?year=`, `PUT /songs/{date}`, `DELETE /songs/{date}`, `GET /songs/search`, `POST /songs/sync` | Songs, Suche und Sync |
| `/connectors`, `/connectors/spotify`, `…/authorization`, `…/link` | Zugangsdaten, Verbinden, Trennen |

| Route (`/public/v1`) | Zweck |
| --- | --- |
| `GET /resume`, `/contact`, `/profile-images`, `/legal-pages/{key}`, `/landmarks`, `/quiz/questions` | Inhalte, aufgelöst |
| `GET /song`, `GET /song/cover` | Gezeigter Song und sein Cover |

### Fehlercodes

| Code | Status | Wann |
| --- | --- | --- |
| `resume_entry_not_found`, `contact_method_not_found`, `profile_image_not_found`, `landmark_not_found`, `quiz_question_not_found`, `song_not_found` | 404 | Unbekannter Eintrag |
| `contact_methods_outdated` | 409 | Die gesendete Reihenfolge enthält nicht genau die vorhandenen Kontaktmethoden |
| `icon_not_found` | 422 | Icon, das es in seinem Satz nicht gibt |
| `legal_page_not_found` | 404 | Public-API: Der Rechtstext wurde nie veröffentlicht |
| `legal_version_not_found` | 404 | Unbekannte Version |
| `legal_page_conflict` | 409 | `revision` des Entwurfs ist veraltet |
| `legal_page_not_published` | 409 | Verwerfen ohne eine Version, auf die es zurückgeht |
| `legal_page_incomplete` | 422 | Veröffentlichen ohne beide Sprachen oder mit einem Bild |
| `effective_date_invalid` | 422 | Stand-Datum vor dem der letzten Version oder nach heute |
| `location_search_unavailable` | 503 | Photon antwortet nicht |
| `quiz_question_duplicate` | 409 | Frage gibt es schon |
| `quiz_full` | 409 | Mit der neuen Frage oder dem Import wären es mehr als 2.000 |
| `quiz_import_unreadable`, `quiz_import_empty`, `quiz_import_too_many` | 422 | Datei nicht lesbar; keine Frage zum Übernehmen; mehr als 2.000 Fragen |
| `song_date_in_future` | 422 | Song für einen späteren Tag |
| `connector_not_found`, `connector_state_invalid`, `connector_code_invalid`, `connector_credentials_invalid`, `connector_account_not_allowed`, `connector_unavailable` | wie holzhacker | Connector |
| `spotify_quota_exceeded` | 503 | Kontingent verbraucht; `data.retryAt` |

### Ports und Umgebung

| Variable | App | Zweck |
| --- | --- | --- |
| `BIRTH_DATE` | Website | Alter auf Home; steht nur in der Umgebung, nie im Repo |
| `PHOTON_URL` | API | Vorbelegt mit dem öffentlichen Server |
| `CONNECTOR_KEYS` | API, Worker | `1:<base64>,…`, 32 Byte pro Schlüssel |
| `SPOTIFY_ACCOUNTS_URL`, `SPOTIFY_API_URL` | API, Worker (nur Tests und E2E) | Ziel des Ersatz-Servers; in Produktion abgelehnt |

E2E bekommt einen kleinen Ersatz-Server für Spotify und Photon auf Port `4114` (`4112` gehört dem Worker der Entwicklung). Kein Test spricht mit den echten Diensten.

## Slices

Jeder Slice ist ein Commit auf `develop`. Du prüfst ihn, bevor er committet wird.

### Design und Spike

**X1 – Website, Inhalte und Song-Karte**
- Im [Website-Design-System](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX) prüfen und ergänzen: `PageHome`, `PageResume` (überlappende und laufende Stationen, viele Tags), `PageContact` ohne Profilbild, `PageLegal`; `SongCard` ohne Hover-Schleier, mit Datum und festem Spotify-Zeichen, lange Titel
- **Du gibst sie frei, bevor W1 beginnt**
- Umgesetzt und am 26.12.2026 freigegeben: alle genannten Karten und `ContactLinks`, dazu neu `PageResumeList`. Dabei entschieden:
  - Die Liste aller Stationen (`PageResumeList`) erscheint ohne JavaScript und beim Drucken
  - Titel, Interpret und Album der Song-Karte stehen auf iPhone und iPad vertikal mittig zum Cover; das Spotify-Zeichen steht auf dem iPhone unter dem Cover, auf dem iPad rechts unten, ab `lg` unter den Angaben
  - Der Hover der Kontakt-Icons bleibt orange wie in v2, obwohl er auf Weiß nur 2,9:1 erreicht; ohne Hover sind sie schwarz
  - Tabellen in Rechtstexten haben die Schriftgröße des Fließtexts

**X2 – Dashboard**
- Im [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS) ergänzen: Modul-Liste unter `md`; Lebenslauf, Kontakt, Profilbilder; Rechtstext-Editor mit Stand-Datum; Landmarks mit Ortssuche; Quizfragen (Liste, Formular); Song wählen, Verlauf, Stand des Syncs; Connector in allen Zuständen; Reminder-Mail und Alert
- Leer, beim Laden, mit Fehler und ohne Netz
- **Du gibst jeden Teil frei, bevor seine D-Slices beginnen**
- Teil 1 umgesetzt und am 26.12.2026 freigegeben: `PageModules`, `PageResumeEntries`, `PageResumeEntry`, `PageContactMethods`, `IconPicker`, `PageProfileImages`, `PageLegalPages`, `PageLegalEditor`, `PageLegalVersions`, `LegalDialogs`, `ModuleStates`. Dabei entschieden:
  - Eine Station hat eine eigene Seite, eine Kontaktmethode öffnet ihr Formular unter der Zeile
  - Optionale Felder tragen „optional“ neben dem Label; Pflicht ist der Normalfall
  - „Rechtstexte“ trägt in der Sidebar `scale` statt `file-text`, das schon für Unterseiten steht
  - Ein Modul erscheint in Sidebar und Modul-Liste erst, wenn es ein Ziel hat
  - Das Stand-Datum liegt zwischen dem der letzten Version und heute
- Teil 2 umgesetzt und am 27.12.2026 freigegeben: `PageLandmarks`, `PageLandmark`, `PageLandmarkPhone`, `LocationField`, `ImagesField`, `PageQuizQuestions`, `PageQuizQuestion`, `PageQuizQuestionPhone`, `AnswersField`, `QuizStates`; angepasst sind `PageQuizImport`, `ImportPreview` und `ModuleStates`. Dabei entschieden:
  - Landmark und Quizfrage haben eine eigene Seite, mit der Leiste und den Regeln der Station
  - Die Ortssuche ist eine reine Suche, ohne die Karte aus v2, weil das API nur Treffer zu einem Text liefert. Koordinaten von Hand gehen nicht nur, wenn Photon ausfällt, sondern auch ohne Treffer
  - Landmarks sind nach Datum sortiert, ohne Datum am Ende; Quizfragen nach dem Anlegen, je die neuesten zuerst
  - Import und Export stehen im Menü der Fragenliste. In der Vorschau steht die Prüfung gleich hinter der Zeilennummer, damit der Grund auf dem iPhone ohne Scrollen zu sehen ist

**X3 – Website, Jannegram und Quiz**
- Beide fehlen im Design-System ganz. Jannegram: Globus, Karte, Bottom-Sheet, Liste, ohne WebGL, ohne Landmarks
- Quiz: Intro, Frage, ausgewählt, eingeloggt, richtig, falsch, jeder Joker, Anzeige der 15 Level mit beiden Sicherheitsstufen (auf dem iPhone eingeklappt), Aufhören, alle drei Enden, zu wenige Fragen
- **Du gibst sie frei, bevor W3 und W4 beginnen**
- Umgesetzt im [Website-Design-System](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX) und am 27.12.2026 freigegeben. Der erste Entwurf wich zu weit von v2 ab und erfand Texte; der zweite geht von den Screens aus v2 aus. Jannegram: `PageJannegram`, `PageJannegramPlace`, `PageJannegramPlaces`, `PageJannegramPhone`, `PageJannegramPhonePlaces`, `GlobeMarker`, `GlobeStates`, `PlacePopup`. Quiz: `PageQuizStart`, `PageQuizStartPhone`, `QuizLogo`, `PageQuizLevel`, `PageQuizQuestion`, `PageQuizPhone`, `PageQuizPhoneLevels`, `PageQuizRight`, `PageQuizWrong`, `PageQuizEnd`, `QuizAnswer`, `QuizJokers`, `QuizNotices`:
  - **Wie v2:** halber Globus, Popup mit einem Bild und Pfeilen, Glasperlen als Marker, Start mit Schleier und Hover, Level vor jeder Frage, Joker nur als Zeichen, Ende mit Level und einem Knopf
  - **Neu in Jannegram:** pulsierende Marker mit Anzahl, die Liste „Orte“, das Kreuz am Popup; Quelle und Zoom-Knöpfe klein und gedämpft; auf dem iPhone der Globus statt der Karte
  - **Neu im Quiz:** Flächen mit der Plastizität der Show und abgerundet (Tokens `quiz`, `quiz-deep`, `on-quiz`, `radius-quiz`); „Einloggen“, „Weiter“ und „Aufhören“ mit Rückfrage; die Liste der Level in Orange, mit 5, 10 und 15 in der Textfarbe und dem aktuellen auf einem Balken; ohne Hover ein Knopf unter dem Logo, der erst das Logo zeigt und dann startet
  - Das englische Logo heißt „Who asked“; der Name des Quiz bleibt „Cause nobody asked“

**S1 – Spike Globus**
- three.js direkt unter `/dev/globe`: Textur, Marker, Drehen, Zoomen, Tippen, Bottom-Sheet
- Fällt durch, wenn eins davon auf deinem iPhone nicht geht: flüssig drehen, einen Marker sicher treffen, an der Seite vorbeiscrollen, nach dem Wechsel der App weiterlaufen
- Dazu Herkunft und Lizenz der Textur klären. Rückfall: r3f und drei wie in v2; Ergebnis hier festhalten
- Umgesetzt und am 27.12.2026 auf deinem iPhone ausprobiert: **three.js direkt bleibt, der Rückfall auf r3f ist nicht nötig.** Dein Befund: Weil die Seite scrollt, lässt sich der Globus nur schwer drehen. Die echte Seite scrollt deshalb nicht:
  - **Für X3 und W3:** Die Bühne füllt die Fläche zwischen Navigation und Footer, der Globus steht seit X3 zur Hälfte darauf. Jeder Finger auf dem Globus dreht ihn, auch nach oben und unten (`touch-action: none` statt `pan-y`), und das Mausrad zoomt ohne Strg. Die Liste der Orte steht dann nicht mehr unter dem Globus
  - `src/components/globe/` in der Website, gerechnet wird in `src/lib/globe/` ohne three.js. `/dev/globe` zeigt 15 bekannte Orte, Liste, Bottom-Sheet und Messwerte; wie `/dev/image` antwortet es im Build nur mit `DEV_ROUTES`
  - Globus samt three.js: 140 kB gzip, dazu React mit 66 kB. Texturen als WebP: 117 kB (2048) und 380 kB (4096). Das iPhone lädt zuerst die kleine und erst beim Heranzoomen die große
  - Ein Finger seitwärts dreht, danach in jede Richtung; nach oben oder unten scrollt er die Seite. Wer den Globus nach Norden kippen will, beginnt also seitwärts oder nimmt zwei Finger
  - Nimmt iOS den WebGL-Kontext weg und gibt ihn nicht zurück, baut sich der Globus nach einer Sekunde neu auf und steht, wo er stand
  - Marker sind in der Mitte des Globus nie näher als 44 px beieinander, sonst werden sie einer mit Anzahl. Ein Tipp darauf zoomt, bis er zerfällt
  - **Für X3:** Näher als 1,6 Erdradien wird die Textur unscharf. Auf dem iPhone bleiben dort Orte mit weniger als etwa 290 km Abstand ein Marker (Berlin, Potsdam, Hamburg). Es braucht deshalb eine Auswahl „mehrere Orte“ im Sheet, die der Prototyp schon andeutet
  - **Für X3:** Herangezoomt füllt der Globus seine Fläche bis an die Ränder; auf 4K sind die Marker zu klein, weil sie nicht mit der Schrift wachsen; dass Strg und Mausrad zoomen, sieht niemand
  - E2E `tests/globe.spec.ts` in vier Geräten: drehen, scrollen, zwei Finger, Strg und Mausrad, Marker, Gruppe, Liste, Stillstand ohne Bewegung, verlorener Kontext, ohne WebGL. Einmalig in WebKit gelaufen (ohne die beiden Tests mit Fingern, die nur Chromium nachstellen kann) und im Simulator des iPhone 17 angesehen, auch nach dem Wechsel der App

### Teil 1 – Inhalte

**A1 – Grundlage und einfache Module**
- Ansichten für Module, Sichtbarkeit, Sitemap; Zwecke `logo` und `profile-image`; Lebenslauf, Kontaktmethoden mit Icons, Profilbilder
- Tests: jede Pflichtangabe, Ende vor Beginn, unbekanntes Icon, verbotene Adressen (`javascript:`), Reihenfolge, Uploads werden mit dem Eintrag frei, ausgeblendetes Modul fehlt in Sitemap und `hreflang`
- Umgesetzt. Dabei entschieden:
  - `resolve` antwortet für Module mit `kind: "module"`: sichtbare und das Quiz immer, ausgeblendete nur im Draft-Modus, Rechtstexte seit A2 nach der ersten Version
  - Die Website zeigt ein Modul erst, wenn es in `MODULE_VIEWS` (`apps/web/src/lib/modules.ts`) steht; bis dahin 404 und kein Eintrag in der Sitemap. **W1 trägt `resume` und `contact` ein**, spätere Slices ihre Module
  - Beginn und Ende dürfen im selben Monat liegen. Daten in der Zukunft sind erlaubt; W1 begrenzt die Balken auf die Achse
  - Adressen je Typ: `link` nur `https:`, `email` nur `mailto:` mit einer Adresse ohne Zusätze, `phone` nur `tel:` mit 3–15 Ziffern. Der Link einer Organisation darf auch `http:` sein
  - Verschwindet ein gespeichertes Icon mit einem Update aus seinem Satz, erscheint das Ersatz-Icon seines Typs (`globe`, `mail`, `phone`); beim nächsten Speichern muss ein vorhandenes gewählt werden
  - Ein Eintrag nimmt nur Uploads, die für seinen Zweck hochgeladen wurden; sonst `upload_not_found`

**A2 – Rechtstexte**
- Entwurf, Veröffentlichen mit Stand-Datum, Versionen ohne Grenze, Wiederherstellen
- Tests: zwei Tabs, Datum rückwärts, unveränderliche Version, 404 und kein Footer-Link vor der ersten
- Umgesetzt. Dabei entschieden:
  - Die Website zeigt immer die letzte Version; es gibt keine zweite Kopie des veröffentlichten Texts. Das API kann Versionen nur anlegen und lesen
  - Ein Entwurf lässt sich mit allem speichern, auch mit einem Bild oder nur einer Sprache; erst das Veröffentlichen lehnt beides ab und nennt die Sprache. So geht beim Autosave kein Text verloren
  - Ein unveränderter Text ergibt keine neue Version, auch nicht mit anderem Stand-Datum
  - Ein Text darf 50.000 Zeichen lang sein, mehr als die 20.000 eines Markdown-Blocks
  - Überschriften rücken wie überall eine Ebene tiefer: `#` wird `<h2>`. Der Hinweis „ab ##“ im Entwurf `PageLegalEditor` stimmt nicht; **D2 schreibt „ab #“**
  - Der Draft-Modus zeigt Rechtstexte nicht als Entwurf; das macht nur die Vorschau im Dashboard
  - Die Navigation des Public-API nennt die veröffentlichten Texte (`legalPages`). Der Footer verlinkt sie erst, wenn sie auch in `MODULE_VIEWS` stehen; **W2 trägt `imprint` und `privacy` ein** und prüft die Links im E2E

**D1 – Module im Dashboard, Lebenslauf, Kontakt, Profilbilder**
- Sidebar und Modul-Liste, drei Bereiche, Icon-Picker, Profilbild im Sidebar-Kopf
- E2E: anlegen, sortieren mit Maus und Tastatur, löschen, ungespeichert verlassen
- Umgesetzt. Dabei entschieden:
  - Module ohne eigene Seite stehen nicht mehr als Platzhalter in Sidebar und Modul-Liste. Rechtstexte, Jannegram, Quiz und Song erscheinen mit ihrem Slice
  - Eine neue Station führt nach dem Speichern zurück zur Liste, eine geänderte bleibt offen. Eine Kontaktmethode klappt nach dem Speichern zu. Während beide speichern, sind ihre Felder gesperrt: Was dann noch getippt würde, ginge verloren
  - Solange kein Icon gewählt ist, folgt es Typ und Adresse: `github.com` ergibt GitHub, eine unbekannte Adresse das Icon des Typs
  - Beim Weitertippen in der Icon-Suche bleiben die letzten Treffer stehen, bis die neuen da sind
  - Aus Telefonnummern verschwinden Trennzeichen und „(0)“, aus „00“ am Anfang wird „+“; gespeichert wird nur, was `tel:` erlaubt
  - Ein getippter Tag zählt auch ohne Enter, sobald das Feld verlassen oder gespeichert wird
  - Das Profilbild im Sidebar-Kopf wechselt nur beim Laden, nicht während der Arbeit
  - Eingabefelder haben unter `md` jetzt überall 16px, wie im Design-System vorgesehen. Bisher waren es 12px, und iOS zoomte beim Tippen hinein; der Bildtest prüft das nun auf jeder Seite

**D2 – Rechtstexte im Dashboard**
- Editor mit Autosave und Vorschau, Veröffentlichen mit Stand-Datum, Versionen
- Umgesetzt. Dabei entschieden:
  - Der Hinweis am Textfeld nennt Überschriften „ab #“, nicht „ab ##“ wie im Design: Auf der Website wird `#` zu `<h2>`
  - Der Dialog zum Veröffentlichen ist mit dem heutigen Tag in Berlin vorbelegt. Erlaubt ist jeder Tag vom Stand der letzten Version bis heute, auch derselbe noch einmal
  - Bis zum Veröffentlichen steht in der Vorschau „Stand: beim Veröffentlichen“, eine alte Version zeigt ihren eigenen Stand
  - Ein Bild lässt sich weder einfügen noch hineinziehen. Steht trotzdem eines im Markdown, sagt es das Feld, und Veröffentlichen geht nicht
  - Fehlt ein Text auf der Website, steht das in der Übersicht, auf der Seite Rechtstexte und in der Modul-Liste
  - Prüfregeln (`missingLegalTexts` in `@jg/content`) und Ansicht (`LegalView` in `@jg/blocks`) sind geteilt; W2 nutzt `LegalView` auf der Website
  - „Im Web ansehen“ gibt es ab der ersten Version. Bis W2 führt es auf die 404-Seite
  - Autosave, Sicherung, Verlassen und Versionen kommen aus denselben Bausteinen wie im Seiteneditor
  - Versionen sind im API nicht löschbar, deshalb setzen die E2E-Tests die Rechtstexte direkt in ihrer Datenbank zurück

**W1 – Home, Lebenslauf, Kontakt**
- Tests: Alter am Tag vor, am und nach dem Geburtstag; `sameAs`; Lebenslauf ohne JavaScript
- Umgesetzt. Dabei entschieden:
  - `BIRTH_DATE` ist Pflicht: Ohne einen gültigen Tag startet die Website nicht. In `.env.example` steht ein erfundener. Wer am 29. Februar geboren ist, wird in anderen Jahren am 1. März älter
  - Der versteckte Link zum Quiz erscheint, sobald `quiz` in `MODULE_VIEWS` steht (**W4**); bis dahin führte er auf die 404-Seite
  - Der Lebenslauf steht einmal im HTML, als Liste. Die Achsen macht CSS daraus, nur auf dem Bildschirm und nur mit JavaScript (Variante `axes`); ohne JavaScript und beim Drucken bleibt die Liste
  - Der letzte Monat einer Station zählt ganz, beide Achsen haben denselben Maßstab. Kurze Balken behalten in ihrer Spur den Platz, mit dem sie gezeichnet werden (mindestens 1.5rem); wie viel das von der Achse ist, hängt vom Bildschirm ab, deshalb gibt es die Spuren je Layout (Telefon, ab `md`, ab `xl`)
  - Auf dem iPhone wird eine Achse mit mehr als zwei Spuren breiter als im Design, damit jeder Balken 24 px breit bleibt. Reicht die Höhe nicht, etwa im Querformat, scrollt die Seite
  - Links zu Organisationen und Profilen öffnen einen neuen Tab, wie alle Links auf andere Websites
  - `sameAs` steht auf der Kontaktseite (`ContactPage`), an derselben Person wie auf Home
  - Ohne Stationen oder ohne Kontaktmethoden und Bilder steht dort „Hier ist noch nichts.“

**W2 – Rechtstexte auf der Website**
- Dazu der Entwurf der Texte, außerhalb des Repos
- Umgesetzt. Dabei entschieden:
  - Die Website zeigt die letzte Version mit ihrem Stand; ältere gibt es nur im Dashboard
  - Die Beschreibung für Suchmaschinen steht im Code und zitiert den Text nicht: Im Impressum stünde dort die Anschrift
  - Der Entwurf der Texte beschreibt, was die App heute tut. Was erst mit Teil 2 und 3 oder Phase 6 dazukommt, steht als Baustein daneben und kommt mit dem jeweiligen Teil in eine neue Version

**W3 – Kontakt im Footer**
- Am 27.12.2026 gewünscht: Der Kontakt steht wie in v2 im Footer und nicht in der Navigation
- Umgesetzt. Dabei entschieden:
  - `contact` hat in `MODULES` den Platz `footer`, hinter den Rechtstexten. Im Dashboard ist er damit nicht mehr sortierbar und nicht ausblendbar; die Seite antwortet immer. Eine gespeicherte Navigation mit dem Kontakt braucht keine Migration
  - Sprache und Theme zeigen auf dem Smartphone nur ihr Icon (mit Text für Screenreader): Mit ihren Texten passen die fünf Einträge auf 402 px nicht in eine Zeile

**E1 – Ablauf Teil 1**
- Alles über die Oberflächen gepflegt und auf der Website gesehen, vier Geräte, beide Themes, beide Sprachen; danach PR nach `main`
- Umgesetzt:
  - E2E `tests/user/modules-flow.spec.ts`; das API räumt nur auf. Im Dashboard entstehen zwei Stationen, zwei Kontaktmethoden, ein Profilbild und beide Rechtstexte. Ein Besucher ohne Anmeldung sieht sie auf Deutsch und Englisch; jeder Link in Kopf und Footer führt zu einer Seite, und kein Bild, Skript oder Font kommt von einer fremden Domain
  - Danach auf dem Smartphone: Titel ändern, Kontaktmethode und Profilbild löschen, Datenschutz neu veröffentlichen. Die Website zeigt den neuen Stand, beide Versionen bleiben im Dashboard. Ein ausgeblendeter Lebenslauf fehlt in Navigation und Sitemap und antwortet mit 404
  - Die Seiten der Module im Dashboard auch auf Englisch in vier Geräten und beiden Themes. Dabei angeglichen: Der Lebenslauf heißt auf Englisch überall „Resume“, bisher in der Sidebar „CV“
  - Jannegram hatte bis W3 keine Seite, sein Tab führte bis dahin auf die 404-Seite

### Teil 2 – Jannegram und Quiz

**P1 – Quiz im Paket**
- Schema, Ziehen einer Runde, Zustände, Joker, Import und Export in `@jg/content/quiz`
- Tests: jeder Übergang und jeder verbotene; Sicherheitsstufen; Joker mit festem Zufall und ihre Quoten über viele Runden; Joker nach 50:50; weniger als 15 Fragen; CSV aus Excel und Numbers; Export und Import ergeben dasselbe
- Umgesetzt. Dabei entschieden:
  - Zwei Eingänge: `@jg/content/quiz` mit Spiel, Konstanten und Export lädt kein zod; Schema und Import kommen für das API aus `@jg/content`
  - Eine Frage speichert `correct` wie die Datei (`a`–`d` oder `all`); eine richtige Antwort bei `obligatory` oder `all` bei `normal` lässt sich nicht speichern. Höchstens 300 Zeichen für eine Frage, 150 für eine Antwort
  - Die Antworten einer Runde stehen wie in v2 in zufälliger Reihenfolge, und die Runde nennt die Art der Frage nicht
  - Was in einem Zustand nicht erlaubt ist, ändert nichts, statt einen Fehler zu werfen: ein zweiter Klick oder ein später Timer
  - Wie sicher sich die Person am Telefon ist (50 bis 95 %), sagt nichts darüber, ob sie recht hat
  - Der Import liest auch das einfache CSV von Excel, das nicht UTF-8 ist, Spalten in jeder Reihenfolge und leere Zeilen. Eine Zeile mit mehr Zellen als Spalten ist ein Fehler: Dort fehlen fast immer Anführungszeichen
  - Bei gleichen Zeilen zählt die erste gültige. Beim Ersetzen zählen nur Duplikate innerhalb der Datei

**A3 – Ortssuche und Landmarks**
- Tests: Cache, Drosselung, Ausfall, Treffer ohne Stadt, Reihenfolge der Bilder
- Umgesetzt. Dabei entschieden:
  - `label` ist nur der Name („Zugspitze“), die Adresse steht in den übrigen Feldern; ohne Namen ist es die Straße mit Hausnummer. Das Land ist ein Code (`DE`), Dashboard und Website zeigen es in ihrer Sprache
  - Gesucht wird in der Sprache des Nutzers, höchstens 8 Treffer. Eine Suche pro Sekunde geht an Photon, weitere warten bis zu 2 Sekunden; danach und nach 3 Sekunden ohne Antwort `location_search_unavailable`. Dazu höchstens 30 Suchen pro Minute
  - Auch „nichts gefunden“ bleibt 24 Stunden im Cache, ein Ausfall nie. Der Suchtext steht weder in Redis noch im Log
  - Lesen sich zwei Treffer gleich, bleibt der bessere. Ohne Stadt bleiben beide, weil es zwei Seen sein können; die Koordinaten nach der Wahl unterscheiden sie
  - Von Hand und aus der Suche ist dieselbe `Location`; von Hand hat sie keine `providerId`. Das Public-API lässt die `providerId` weg
  - 1 bis 60 Bilder wie in der Galerie, Alt-Text höchstens 200, Name höchstens 120 Zeichen. Ein Datum in der Zukunft ist erlaubt, wie beim Lebenslauf

**A4 – Quizfragen**
- Verwaltung, Vorschau, Übernahme, Export
- Tests: Ergänzen und Ersetzen, Abbruch mitten in der Transaktion lässt alles, wie es war
- Umgesetzt. Dabei entschieden:
  - Zwei Fragen, die sich in einer Sprache gleichen, verhindert die Datenbank selbst, auch bei gleichzeitigem Speichern. Der Fehler nennt die Sprache, in der es die Frage schon gibt
  - Die Liste kommt seitenweise mit zwei Zahlen: gefundene Fragen und alle. Für die Seite einer Frage gibt es dazu `GET /quiz/questions/{id}`
  - Die Datei geht in Base64 an das API und nicht als Text: So bleibt die Kodierung erhalten, und auch das einfache CSV von Excel ist lesbar. Nur die beiden Import-Routen nehmen dafür mehr als 1 MiB an
  - Die Vorschau nennt zu jeder Zeile alle Gründe, dazu, wie viele Fragen beim Ergänzen und beim Ersetzen dazukommen und wie viele es schon gibt
  - Der Import vergleicht mit dem Stand in seiner Transaktion, nicht mit dem der Vorschau. Kommt keine Frage dazu, ändert er nichts und antwortet mit `quiz_import_empty`, auch wenn es alle schon gibt
  - Zusätzlicher Fehler `quiz_import_too_many` bei mehr als 2.000 Fragen in der Datei; über 8 MB antwortet `payload_too_large`
  - Auch das Quiz nimmt höchstens 2.000 Fragen auf (`quiz_full` beim Anlegen und Ergänzen), und 8 MB reichen für so viele deutsche und englische Fragen in voller Länge. Sonst ließe sich ein großer Export nicht wieder importieren
  - Der Export steht in der Reihenfolge des Anlegens. Export und Import mit „Ersetzen“ ergeben dieselbe Datei
  - Im Audit-Log stehen das Löschen einer Frage und jeder Import, nicht der Modus

**D3 – Jannegram im Dashboard** · Liste, Formular, Ortssuche, mehrere Bilder
- Umgesetzt. Dabei entschieden:
  - Galerie und Landmark teilen sich ein Feld für mehrere Bilder (`ImageSet`), Lebenslauf und Landmark das für Tags (`TagsField`)
  - Ein Treffer füllt den Namen, solange niemand ihn geändert hat: Auch ein zweiter Treffer ersetzt den Namen des ersten. Ein getippter Name bleibt, in beiden Sprachen
  - Ein Bild ohne vollständigen Alt-Text trägt den Punkt sofort, nicht erst nach „Speichern“
  - Solange Bilder hochladen, lässt sich nicht speichern, und Verlassen fragt nach, wie beim Logo im Lebenslauf
  - Koordinaten gehen mit Punkt oder Komma. Die Felder öffnen die normale Tastatur, weil der Ziffernblock des iPhones kein Minus hat
  - Ein Ort von Hand hat keine Adresse. Ohne `providerId`, aber mit Adresse, zeigt das Formular ihn als gewählten Ort, damit beim Speichern nichts verloren geht
  - Fällt die Suche aus, versucht das Dashboard es nicht von selbst noch einmal. Der gewählte Ort bleibt, bis Koordinaten eingetippt sind
  - Der Ersatz-Server (`apps/e2e/src/substitute-server.ts`) kennt vorerst nur Photon; Spotify kommt mit Teil 3 dazu

**D4 – Quiz im Dashboard** · Liste mit Suche und Filter, Formular, Import und Export; ein Hinweis bei weniger als 15 Fragen
- Umgesetzt. Dabei entschieden:
  - Suche und Filter stehen in der Adresse, auch in der einer geöffneten Frage. „Zurück zum Quiz“ führt deshalb zur selben Liste; nach dem Anlegen erscheint die Liste ohne Filter, damit die neue Frage oben steht
  - Ein Wechsel zu „Obligatorisch“ und zurück behält die gewählte richtige Antwort, solange die Frage offen ist
  - Fehlt eine Antwort und die Wahl der richtigen, stehen beide Hinweise unter den Antworten
  - Zustand und Zahlen der Vorschau hängen am Modus: Was es schon gibt, ist beim Ersetzen gültig. Doppelte Zeilen in der Datei bleiben Duplikate
  - Die Vorschau scrollt in ihrer eigenen Box, damit Modus und „Übernehmen“ auch bei 2.000 Zeilen erreichbar bleiben. Einen unbekannten Typ zeigt sie so, wie er in der Datei steht
  - „Ersetzen“ fragt nur nach, wenn es schon Fragen gibt
  - Eine Datei über 8 MB lehnt schon das Dashboard ab, ohne sie hochzuladen
  - Das Auswahlfeld des Audit-Logs ist jetzt ein gemeinsames (`FilterSelect`)

**W3 – Globus**
- E2E: Landmark über Marker und Liste öffnen, „Zurück“, geteilter Link, ohne WebGL, `prefers-reduced-motion`; das Bundle anderer Seiten wächst nicht
- Umgesetzt. Dabei entschieden:
  - Der Ort steht auf jeder Zoomstufe in der Mitte der unteren Hälfte, auch beim Heranzoomen. In v2 wandert er dabei nach oben, wo jetzt das Popup steht
  - „Zurück“ schließt den Ort, egal wie viele man sich angesehen hat. Das Kreuz an einem geteilten Link bleibt auf der Seite
  - Der geöffnete Ort steht schon im HTML, eine unbekannte `id` öffnet nichts. Ohne JavaScript führen die Links der Liste zu ihm, seine Bilder stehen dann nebeneinander
  - Marker werden ab 1,625 rem Abstand einer mit Anzahl, wie in den Designs. Berlin und Potsdam bleiben immer einer; ein Tipp darauf öffnet den neuesten Ort. Die Liste enthält dann nur diese beiden, unter `lg` nach dem Schließen; öffnet man einen anderen Ort, verschwindet sie. „Orte“ zeigt wieder alle
  - Unter `lg` schließt „Orte“ den geöffneten Ort und zeigt die Liste
  - „Näher heran“ und „Weiter weg“ sind am Ende des Zooms gedämpft
  - Wie beim Kontext in S1 bleibt der Globus stehen, wo er stand, auch mit geöffnetem Ort
  - Schließt man die Lightbox, zeigt das Popup das zuletzt gesehene Bild
  - Lightbox und Karussell laufen um: Nach dem letzten Bild kommt das erste, auf allen Seiten
  - Übersicht: Ein aufgeklappter Streifen bleibt offen, wenn der Zeiger zwischen zwei Streifen steht, und noch 1,5 Sekunden, nachdem er die Reihe verlassen hat. Vorher schloss er nach 250 ms, und alles rückte. Welcher offen ist, merkt sich `src/scripts/strips.ts`; ohne JavaScript gilt weiter Hover
  - Projekte zeigen ihr Logo ohne Einstellung: Ist kein Kartenbild gewählt, gilt die erste Bild-Eigenschaft (`cardImageOf`). „Keins“ steht dort nur noch zur Wahl, wenn die Collection keine Bild-Eigenschaft hat; ein Projekt ohne Logo zeigt auf den Kacheln sein Titelbild
  - Der Status im Kopf eines Projekts verlinkt wie in v2 die Anwendung, auch wenn die URL nicht „Auf Karten“ steht: Dort sind Links ohnehin nicht zu sehen. Ist eine URL gewählt, gilt diese
  - Kontakte brechen erst um, wenn die Breite nicht reicht. Der Telefonhörer ist etwas kleiner gezeichnet, bei gleicher Linienstärke, damit er so groß wirkt wie die anderen Zeichen. In der Liste der Landmarks füllen auch hochkante Bilder nur ihr Quadrat
  - Der Globus mit three.js wiegt 134 kB gzip und lädt nur hier, die Seite selbst 6 kB. Andere Seiten laden weiterhin kein React
  - `/dev/globe` zeigt jetzt die echte Seite mit 15 bekannten Orten statt des Spikes; die E2E-Tests nutzen sie auf allen Geräten. Auf 4K laufen nur die Tests, die von der Größe abhängen, weil dort ohne Grafikkarte jeder andere Test langsamer würde
  - Die Seite hat keine Beschreibung für Suchmaschinen, weil es dafür noch keinen Text gibt

**W4 – Quizshow**
- E2E: gewinnen, verlieren mit und ohne Sicherheitsstufe, aufhören, jeder Joker, ganze Runde nur mit der Tastatur, `noindex`
- Umgesetzt. Dabei entschieden:
  - Der Server zieht bei jedem Aufruf der Seite eine neue Runde. „Nochmal versuchen“ und „Neustarten“ schicken die `id`s der letzten Runde an `/quiz/round` mit (`avoid`)
  - Fällt die Verbindung am Ende einer Runde weg, steht dort „Gerade nicht erreichbar“ mit „Neu laden“; das versucht es noch einmal, ohne die Seite neu zu laden
  - Die Funken zeichnet ein 2D-Canvas statt three.js: ab Level 10 nach einer richtigen Antwort und am Ende, mit jedem Level dichter. Das ganze Quiz wiegt damit 8 kB gzip
  - Nach dem Einloggen sind die Antworten `disabled`. Der Fokus geht dabei auf den Knopf darunter, der nach der Auflösung „Weiter“ heißt, sonst verlöre die Tastatur ihren Platz
  - Das Ergebnis eines Jokers wird mit den Wörtern angesagt, die schon auf der Seite stehen: sein Name und die Buchstaben, beim Publikum mit Prozent
  - Telefon und Experte antworten an ihrem eigenen Knopf mit dem Buchstaben, an den Antworten steht nur das Publikum. Vorher trug eine Antwort bis zu zwei Prozentzahlen und zwei Zeichen, die niemand auseinanderhielt. Wie sicher sich die Person am Telefon ist, entfällt deshalb
  - Benutzte Joker und die Antworten, die 50:50 ausschließt, sind nur ausgegraut, nicht durchgestrichen
  - Die Seite hat keine Beschreibung für Suchmaschinen. Den Text aus v2 gibt es nur auf Deutsch, er nennt eine fremde Marke, und die Seite ist ohnehin `noindex`

**E2 – Ablauf Teil 2** · Import einer CSV bis zur gespielten Runde, Landmark bis zum Globus; danach PR nach `main`
- Umgesetzt:
  - E2E `tests/user/jannegram-quiz-flow.spec.ts`; das API räumt nur auf. Besucher und Smartphone teilt er sich mit dem Ablauf aus E1 (`src/visitor.ts`)
  - Quiz: Eine CSV mit genau 15 Fragen, eine davon obligatorisch, wird im Dashboard importiert. Ein Besucher findet das Quiz über „Janne“ auf Home und gewinnt eine Runde auf Deutsch und eine auf Englisch; jede importierte Frage kommt genau einmal vor. Danach auf dem Smartphone eine Frage ändern, die nächste Runde kennt sie, und löschen: Mit 14 Fragen gibt es kein Spiel mehr
  - Jannegram: Zwei gesuchte Orte mit Bildern und Alt-Texten werden zu Markern auf dem Globus. Der Besucher öffnet einen über seinen Marker, blättert durch die Bilder und ruft die geteilte Adresse auf Englisch auf. Danach auf dem Smartphone einen umbenennen und den anderen löschen
  - Bilder, Skripte und Fonts kommen auch hier nur von der eigenen Domain

### Teil 3 – Song of the Day

**A5 – Connector und Spotify**
- Keyring, Zugangsdaten, OAuth, Trennen, Neuverschlüsseln, Alert
- Tests: fremder oder alter `state`, widerrufener Zugang, falsche Zugangsdaten, Schlüsselwechsel, keine Secrets in Antworten und Logs

**A6 – Songs und Playlists**
- Songs, Suche, Zwischenspeicher, Cover, Sync
- Tests: Löschen bei ausgefallenem Spotify, gelöschte Playlist, anderes Konto, über 100 Songs, Jahreswechsel, Sommerzeit, der heutige Song erscheint erst nach Mitternacht und leert dabei den Cache, `429` in beiden Formen

**A7 – Reminder**
- Schedule, Mail in DE und EN, Magic Link mit eigenem Ablauf und Ziel
- Vorab prüfen, ob better-auth pro Link eine eigene Gültigkeit zulässt; sonst bekommt der Reminder einen eigenen Token-Typ mit denselben Regeln (gehasht, einmalig)
- Tests: schon ein Song da, nicht verbunden, Ablauf um Mitternacht, zweiter Klick; das Ziel ist nur eine Seite des Dashboards

**D5 – Connector im Dashboard** · Einrichten mit Anleitung und kopierbarer Redirect-URI, Verbinden, Fehler, Trennen

**D6 – Song im Dashboard** · Song wählen (auf dem iPhone zuerst gedacht, weil der Reminder dorthin führt), Verlauf nach Jahr, nachtragen, löschen, Stand des Syncs

**W5 – Song-Karte** · Cover über die eigene Domain; ohne Song und ohne Angaben fehlt die Karte. E2E prüft, dass keine Anfrage die eigene Domain verlässt

**E3 – Ablauf Teil 3** · Verbinden → Reminder in Mailpit → Song für heute wählen, Karte bleibt → Song für gestern nachtragen → Karte auf Home → löschen → Playlist im Ersatz-Server stimmt; einmal von Hand mit dem echten Spotify; danach PR nach `main`

## Reihenfolge

```
Teil 1   X1 ─┬─▶ W1 ─▶ W2 ───────────────┐
         A1 ─┴─▶ A2 ─┐                   ├─▶ E1
         X2 ─────────┴─▶ D1 ─▶ D2 ───────┘

Teil 2   S1 ─▶ X3 ─┬─▶ W3 ───────────────┐
         A3 ─▶ D3 ─┘                     ├─▶ E2
         P1 ─▶ A4 ─▶ D4 ─▶ W4 ───────────┘

Teil 3   A5 ─▶ A6 ─▶ A7 ─▶ D5 ─▶ D6 ─▶ W5 ─▶ E3
```

| Slice | braucht |
| --- | --- |
| D1, D2 | X2; A1 bzw. A2 |
| W1, W2 | X1; A1 bzw. A2 |
| X3 | S1 (was der Globus auf dem iPhone kann, bestimmt sein Design) |
| W3 | X3, A3 |
| W4 | X3, P1, A4 |
| D3, D4 | X2; A3 bzw. A4 |
| A6 | A5 |
| A7 | A6 |
| D5, D6 | X2; A5 bzw. A6 und A7 |
| W5 | X1, A6 |

Vorschlag für den Anfang: X1, X2 (Teil 1) und S1, weil sie auf dich warten; A1, A2 und P1 laufen derweil.

## Fertig, wenn

- [ ] Kein Eintrag der Navigation, des Footers und der Sidebar führt mehr ins Leere
- [ ] Lebenslauf, Kontakt, Profilbilder, Landmarks und Quizfragen lassen sich im Dashboard vollständig pflegen, auch auf dem iPhone
- [ ] Impressum und Datenschutzerklärung lassen sich veröffentlichen; jede frühere Fassung ist mit Stand-Datum einsehbar. Ihre Texte kommen erst zum Release (Phase 6)
- [ ] Der Globus läuft auf deinem iPhone flüssig; ohne WebGL und mit der Tastatur sind alle Orte erreichbar
- [ ] Eine Quizrunde lässt sich mit Finger, Maus, Tastatur und Screenreader spielen, und jeder Joker hält sich an die Regeln
- [ ] Quizfragen überstehen Export und Import unverändert
- [ ] Ein Song lässt sich eintragen und löschen, während Spotify nicht erreichbar ist; die Playlist holt es nach
- [ ] Der Reminder führt mit einem Klick zu „Song wählen“
- [ ] Die Website lädt nichts von fremden Domains
- [ ] Im Repo stehen weder persönliche Daten noch Spotify-Inhalte, Quizfragen oder Secrets
- [ ] `pnpm check` und `pnpm e2e` sind grün, in vier Geräten, beiden Themes und beiden Sprachen
- [ ] Jeder Slice wurde geprüft und auf `develop` committet; jeder Teil hat seinen PR nach `main`

## Von dir benötigt

- [x] **Vor D1 und W1:** Freigabe der Designs aus X1 und X2 (Teil 1)
- [x] **Vor D3 und D4:** Freigabe der Designs aus X2 für Teil 2
- [ ] **Vor D5 und D6:** Freigabe der Designs aus X2 für Teil 3
- [x] **Vor X3:** S1 einmal auf deinem iPhone ausprobieren
- [x] **Vor W3 und W4:** Freigabe der Designs aus X3
- **Zurückgestellt bis zum Release (Phase 6, am 27.12.2026 entschieden):** sämtliche Inhalte, auch Impressum und Datenschutzerklärung. Die Entwürfe der Rechtstexte liegen außerhalb des Repos
- [ ] **Vor E3:** Spotify-App mit der Redirect-URI `http://127.0.0.1:5110/settings/connectors/spotify`. Spotify erlaubt pro Entwickler nur **eine** Client-ID und verlangt ein Premium-Konto: Prüfe, ob v2 oder holzhacker sie schon belegt. Die App von v2 kann v2.1 mitbenutzen, wenn du die neue Adresse dort ergänzt. Die Bedingungen von Spotify nimmst du selbst an
