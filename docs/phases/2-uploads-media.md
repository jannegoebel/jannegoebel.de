# Phase 2 – Uploads und Medien

Ziel: Bilder gehen vom Browser direkt in den Bucket, der Worker rechnet daraus WebP-Varianten ohne Metadaten, und Website wie Dashboard zeigen sie mit `srcset` in der passenden Größe. Was nichts mehr verwendet, wird frühestens 7 Tage später gelöscht. Phase 3 bekommt damit fertige Bausteine: `Image` im API, ein Bild-Feld im Dashboard und die Bild-Komponente in `packages/blocks`. Siehe [plan.md](../plan.md#2--uploads-und-medien) und [app.md](../app.md#api).

Grundlage ist die [Phase 2 von holzhacker](../../../holzhacker/holzhacker-docs/phases/2-organisation-core.md) mit `src/storage` und `src/modules/uploads`. Übernommen werden Storage-Plugin, Presigned `PUT`, Prüfung per `HEAD`, Zustände, Erkennung des Typs an den ersten Bytes und die Varianten mit sharp. Neu gegenüber holzhacker sind Verweise statt eines einzelnen Besitzers (ein Bild steckt in Entwurf, veröffentlichtem Stand und Versionen), die Wartezeit von 7 Tagen, größere Breiten für die Website und ein lokaler S3-Dienst. Weg fällt das Verschieben von Varianten: Es gibt keine privaten Bilder.

## Entscheidungen dieser Phase

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Ablauf | `POST /internal/v1/uploads` mit Zweck, Typ und Größe liefert ein Presigned `PUT` mit signiertem `Content-Type` und `Content-Length`, 10 Minuten gültig. Danach `POST …/uploads/{id}/complete`: Das API prüft das Objekt per `HEAD` und stellt es in die Queue `images`. Das Dashboard fragt `GET …/uploads/{id}`, bis es `ready` ist | Wie holzhacker. Die signierte Länge ist die einzige Größengrenze, die ein Presigned `PUT` durchsetzen kann; das API sieht nie eine Datei (`bodyLimit` bleibt 1 MB) |
| Zugriff | Alle Upload-Routen `user`, mit `Origin`-Prüfung wie jede schreibende Route | [ADR 0001](../adr/0001-ein-nutzer-reines-replacement.md); keine Besitzer-Prüfung nötig |
| Zwecke | Ein Register pro Zweck: erlaubte Typen, Höchstgröße, Breiten. Phase 2 bringt nur `image` (Inhalte, Titelbild, OG-Bild, Markdown); die Tests nutzen ihn mit kleineren Grenzen. Phase 5 ergänzt z. B. `profile-image` und `logo` | Eine Pipeline, Regeln pro Verwendung |
| Typen | JPEG, PNG, WebP und AVIF, erkannt an den ersten Bytes, bevor sharp die Datei öffnet. Kein SVG, kein GIF, kein HEIC | SVG kann Skripte tragen. HEIC kann das vorgebaute sharp nicht lesen; Safari auf dem iPhone wandelt Fotos beim Upload ohnehin in JPEG um |
| Grenzen | 30 MB pro Datei; 100 Megapixel und 16383 px pro Seite. Sonst `failed` mit `image_too_large` | Ein 48-MP-Foto vom iPhone passt; 16383 px ist die Grenze von WebP |
| Varianten | WebP, Qualität 82, nach EXIF gedreht, ohne Metadaten. Breiten für `image`: 480, 960, 1440, 1920, 2560, 3840; nie vergrößert, ein schmaleres Bild bekommt zusätzlich seine eigene Breite | Deckt die [Referenz-Geräte](../app.md#referenz-geräte) ab: iPhone volle Breite 402 × 3 ≈ 1200, MacBook 1470 × 2 ≈ 2940, 4K volle Breite 3840. Ohne Metadaten verrät kein Foto seinen Ort |
| AVIF als Ausgabe | Nicht in dieser Phase | Kodieren dauert ein Vielfaches; WebP können alle Zielbrowser. Lässt sich später per Reprocess nachziehen |
| Platzhalter | Der Worker speichert die dominante Farbe (`sharp.stats().dominant`); `Image` liefert sie als `color` | Fläche statt Sprung beim Laden; billiger als BlurHash und ohne Client-Code |
| Original | Bleibt im Bucket, privat und unter einem zufälligen Teil im Schlüssel, bis das Upload gelöscht wird | Neue Breiten oder AVIF lassen sich später aus dem Original rechnen (`uploads:reprocess`); Phase 5 kann Aufnahmedatum und Ort für Jannegram daraus lesen |
| Schlüssel | `<S3_PREFIX>/uploads/<id>/original-<128 bit>` und `…/<breite>-<128 bit>.webp`; jeder Schlüssel läuft durch eine Funktion, die Segmente prüft und das Präfix setzt. `S3_PREFIX` lokal `development` und `e2e` (eigener Bucket), in Phase 6 z. B. `jannegoebel/next` und `jannegoebel/production` | Wie holzhacker. Getrennte Präfixe trennen Umgebungen; die Vorabumgebung `next.` bekommt ihr eigenes |
| Sichtbarkeit | Öffentlich macht die Bucket-Policy, nicht eine ACL am Objekt: anonym lesbar ist nur, was auf `.webp` endet. Originale haben keine Endung und bleiben privat; auch eine Liste des Buckets gibt es nicht. Varianten tragen `Cache-Control: public, max-age=31536000, immutable` | Bilder auf der Website sind öffentlich. Ein Bild im Entwurf ist zwar erreichbar, aber nur über eine unratbare Adresse. Schlüssel ändern sich nie, deshalb darf ewig gecacht werden. Objekt-ACLs ignorieren versitygw und RustFS; die Policy wirkt bei allen getesteten Diensten und hängt nicht davon ab, ob ein Bucket ACLs erlaubt |
| Zustände | Verarbeitung: `pending` → `processing` → `ready` oder `failed` (`not_an_image`, `image_too_large`, `processing_failed`). Verwendung: `unattached` → `attached` ↔ `released` | Wie holzhacker; Verarbeitung und Verwendung sind getrennte Fragen |
| Verweise | Statt eines Besitzers hat jedes Upload eine Menge von Verweisen, z. B. `page:<id>:draft`, `page:<id>:published`, `page-version:<id>`. Module rufen `uploads.sync(ref, ids)` in ihrer Transaktion: Neue Ids bekommen den Verweis, alte verlieren ihn. Ohne Verweis wird es `released` mit `releasedAt`, mit einem neuen wieder `attached` | Ein Bild steckt gleichzeitig in Entwurf, veröffentlichtem Stand und bis zu 20 Versionen ([app.md](../app.md#page)). „Als Entwurf wiederherstellen" holt ein freigegebenes Bild innerhalb der 7 Tage zurück |
| Aufräumen | Täglich 03:30 (Europe/Berlin) auf `maintenance`: löscht Uploads, die seit mindestens 7 Tagen `released` sind, und solche, die 24 Stunden nach dem letzten Schritt noch `unattached` sind. Erst wird es markiert, damit nichts es mehr anhängen kann, dann die Dateien, dann der Datensatz. Ein Fehlschlag hält die anderen nicht auf und lässt den Lauf scheitern | [app.md](../app.md#api): frühestens 7 Tage nach Freigabe |
| `Image` | Gespeichert wird die Upload-Id. DTOs liefern `Image = { id, url, width, height, color, variants: [{ width, url }] }` mit absoluten URLs, `url` ist die größte Variante. Alt-Text und Caption gehören dem Block, nicht dem Upload | Die aufgelöste Page (Phase 3) liefert diese Form; die Renderer rechnen nichts mehr |
| Lokaler S3-Dienst | versitygw (`versity/versitygw`) mit dem posix-Backend in `docker-compose.dev.yml` (Volume) und `compose.e2e.yml` (tmpfs). Ein Init-Container mit der AWS-CLI legt den Bucket an und setzt CORS für das Dashboard und die Policy (`infrastructure/s3-init.sh`); Produktion bekommt dieselben Einstellungen in Phase 6 einmal von Hand. Ergebnis des Spikes in A1 | „Bis Phase 6 läuft alles lokal" ([plan.md](../plan.md#0--fundament)); E2E in der CI braucht keine Zugangsdaten |
| Ohne Storage | In der Entwicklung alle `S3_*` oder keine; ohne antworten Upload-Routen `storage_unavailable`, alles andere läuft. In Produktion Pflicht | Ein frischer Clone startet auch ohne den S3-Container |
| Dashboard-Upload | Eigene Komponente `ImageField` ohne react-dropzone: Klick, Drag-and-drop, Fortschritt über `XMLHttpRequest` (fetch kennt keinen Upload-Fortschritt), Warten auf `ready`, Vorschau, Ersetzen, Entfernen. Typ und Größe werden vor dem Upload geprüft | Eine Abhängigkeit weniger; Paste kommt mit dem Markdown-Editor (Phase 4) |
| Bild-Komponente | `packages/blocks` entsteht in dieser Phase mit nur `Image`: `<img>` mit `srcset`, `sizes` aus dem Aufrufer, `width`/`height` gegen Layout-Sprünge, `loading="lazy"` außer bei `priority`, `decoding="async"`, Hintergrund in `color`. Kein `<picture>`, solange es nur WebP gibt | [ADR 0002](../adr/0002-monorepo-gemeinsame-blocks.md); Registry und die 9 Blocks folgen in Phase 3 |
| Medienübersicht | Keine. Uploads erscheinen nur über die Felder, die sie verwenden | Ohne Inhalte (Phase 3) gäbe es nichts zu sehen; eine Übersicht mit „verwendet in" lohnt sich erst danach |
| Prüfung ohne Inhalte | Dashboard `/dev/image-field` und Website `/dev/image` zeigen Feld und Komponente; das Bild dort trägt den Verweis `dev:image`, damit das Aufräumen es nicht nach 24 Stunden löscht. Die Routen dafür gibt es, wenn `DEV_ROUTES` an ist: standardmäßig überall außer in Produktion, im E2E-Build ausdrücklich an | Wie `/dev/status`; Phase 6 schaltet `/dev/*` in Produktion ab |
| Nicht in dieser Phase | Uploads aus Markdown (`upload:<id>`), Paste, Galerie, Fokuspunkt und Zuschnitt, OG-Bild im Format 1200 × 630, PDFs und andere Dateien, Migration der v2-Bilder | Kommen mit Phase 3, 4, 5 und 6 |

### Ports

| Dienst | Entwicklung | E2E |
| --- | --- | --- |
| S3 (versitygw) | `127.0.0.1:9118` | `127.0.0.1:9119` |

### Fehlercodes

| Code | Status | Wann |
| --- | --- | --- |
| `upload_not_found` | 404 | Unbekannte Id |
| `upload_missing` | 409 | `complete`, aber die Datei ist nicht im Bucket |
| `upload_mismatch` | 409 | Größe oder Typ im Bucket weichen von der Ankündigung ab |
| `upload_not_ready` | 409 | `sync` mit einem Upload, das nicht `ready` ist |
| `upload_too_large` | 413 | Angekündigte Größe über der Grenze des Zwecks |
| `upload_type_not_allowed` | 415 | Angekündigter Typ nicht erlaubt |
| `storage_unavailable` | 503 | Kein Storage konfiguriert oder Bucket nicht erreichbar |

## Slices

Jeder Slice ist ein Commit auf `develop`. Du prüfst ihn, bevor er committet wird. Die Dashboard-Slices brauchen X1 und die jeweiligen API-Slices.

### Design (`X`)

**X1 – Bild-Feld und Bild im Design-System**
- Prüfen, was das [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS) für Block-Formulare schon zeigt; ergänzen: `ImageField` leer (Dropzone mit Hinweis auf Typen und Größe), Drag-over, Hochladen mit Fortschritt, Verarbeiten, fertig mit Vorschau, Ersetzen und Entfernen, Fehler (Typ, Größe, Verarbeitung fehlgeschlagen, Storage nicht erreichbar)
- [Website-Design-System](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX): Bild beim Laden mit Farbfläche, in den Breiten Text, breit und voll
- Prüfung: alle Zustände in den vier Referenz-Geräten und beiden Themes; **du gibst sie frei, bevor D1 beginnt**
- Umgesetzt und freigegeben:
  - Dashboard: neue Komponente `ImageField` mit allen Zuständen. „Entfernen“ fragt nicht nach, weil erst nach 7 Tagen gelöscht wird; „Rückgängig“ steht im Toast. Während die Varianten entstehen, lässt sich das Formular speichern. `UploadDropzone` bleibt für mehrere Bilder (Galerie, Markdown) und nennt dieselben Typen und Grenzen
  - Website: `Image` füllt sich beim Laden ruhig mit `color`, ohne Farbe pulsiert weiter `skeleton`; `width` und `height` reservieren den Platz. Der Bild-Block legt `sizes` je Breite fest: `text` `(min-width: 80ch) 80ch, 100vw`, `wide` `(min-width: 120ch) 120ch, 100vw`, `full` `100vw`
  - Offen für Phase 3: wie die Farbfläche in den eingeklappten Streifen der Übersicht aussieht, deren Bilder grau sind

### API (`apps/api`, `A`)

**A1 – Storage und lokaler S3-Dienst** ✅
- Spike: S3-Container auswählen (siehe Entscheidung), in `docker-compose.dev.yml` und `compose.e2e.yml` mit Init für Bucket, CORS für `http://127.0.0.1:5110` und `5111`, öffentliches Lesen der Varianten
- Env: `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PREFIX`, `S3_PUBLIC_URL`, `S3_FORCE_PATH_STYLE`; `.env.example` mit den lokalen Werten
- `src/storage` aus holzhacker: `ObjectStore` mit `presignPut`, `head`, `get`, `putPublic`, `delete`; Schlüssel nur über `createKeyBuilder`
- `/health` und Status melden Storage nicht: Ein Ausfall des Buckets soll API und Worker nicht neu starten lassen
- Tests: S3-Fake im Speicher für alle späteren Slices, Schlüssel, Secrets nicht im Log; ein Test gegen den echten Container (`PUT` mit falscher Länge wird abgelehnt)
- Spike: geprüft wurden Presigned `PUT` (genau, andere Länge, anderer Typ), `HEAD`, anonymes Lesen einer Variante und eines Originals, anonyme Liste und CORS-Preflight für das Dashboard und eine fremde Origin, jeweils mit ACL und mit Bucket-Policy

  | Dienst | Ergebnis | RAM | Image |
  | --- | --- | --- | --- |
  | versitygw 1.12 | alles mit Policy, ACL wird ignoriert | 22 MiB | 116 MB |
  | SeaweedFS 4.59 | alles mit ACL und mit Policy | 112 MiB | 1,08 GB |
  | RustFS | alles mit Policy, ACL wird ignoriert | 35 MiB | 1,05 GB |

  Garage fiel vorab heraus: Es kennt weder ACLs noch Bucket-Policies, öffentlich lesen geht nur über den Website-Modus mit eigenem Hostnamen pro Bucket. MinIO veröffentlicht keine Community-Images mehr
- Umgesetzt:
  - versitygw, weil es mit Abstand am kleinsten ist, sofort startet und sich ganz über Umgebungsvariablen einrichten lässt. Damit läuft es auch als Service der CI, die keine Startargumente kennt
  - `ObjectStore.put` statt `putPublic`: Ob jemand ein Objekt lesen darf, entscheidet die Policy des Buckets, nicht der Aufruf. Der Fake im Speicher bildet die Policy nach (`readPublic`)
  - Das AWS-SDK schreibt standardmäßig eine Prüfsumme des leeren Bodys in Presigned-URLs; SeaweedFS und RustFS lehnen jeden Upload dann mit `BadDigest` ab. Der Client rechnet Prüfsummen deshalb nur, wo S3 sie verlangt (wie holzhacker)
  - `S3_PREFIX` ersetzt holzhackers Projekt und Umgebung: ein Präfix aus Segmenten, z. B. `development`, `e2e` oder `jannegoebel/production`. `S3_FORCE_PATH_STYLE` für versitygw; Hetzner nutzt den Bucket im Hostnamen
  - Das E2E-API läuft mit `NODE_ENV=production`, wo Storage Pflicht ist; es nutzt deshalb schon jetzt den S3-Container der E2E-Umgebung
  - Der Test gegen den echten Dienst legt einen eigenen Bucket mit derselben CORS-Regel und Policy an und löscht ihn danach. In der CI läuft versitygw dafür als Service
  - Nebenbefund: Dependabot hat `mongo:8` auf `mongo:9` gehoben (`c766ba4`). MongoDB 9 startet nicht auf Daten mit der Feature-Compatibility-Version 8.2; ein bestehendes Entwicklungs-Volume muss einmal mit `mongo:8.2` auf 8.0 gesetzt werden (`setFeatureCompatibilityVersion: "8.0"`). E2E und CI starten immer frisch

**A2 – Uploads und Varianten** ✅
- Modul `uploads` mit Collection, Zwecken und Zuständen wie entschieden; `POST /uploads`, `POST /uploads/{id}/complete`, `GET /uploads/{id}`. Zweimal `complete` ändert nichts
- Queue `images` und Worker: sharp, `failed` ohne Wiederholung für unbrauchbare Bilder, Wiederholung mit Backoff für Storage-Fehler; dominante Farbe
- `ImageSchema` in `src/schemas` und `uploads.images(ids)` für spätere Module
- Tests: falscher Typ, zu groß, `complete` vor dem Upload, abweichende Größe; JPEG, PNG, WebP und AVIF als Fixtures durch sharp; ein nach EXIF gedrehtes Foto mit GPS, dessen Varianten weder Drehung noch Metadaten tragen; eine Textdatei als `.png`; ein schmales Bild bekommt keine vergrößerten Varianten
- Umgesetzt:
  - API und Worker sind getrennte Prozesse: `uploadsPlugin` im API (ankündigen, abschließen, lesen, `images(ids)`), `uploadsWorkerPlugin` im Worker (Varianten). Beide nutzen denselben Service
  - Der Job trägt die Id des Uploads, zweimal `complete` stellt ihn deshalb nur einmal ein. Kann er nicht eingestellt werden, geht das Upload zurück auf `pending` und lässt sich erneut abschließen
  - Unbrauchbare Dateien setzen `failed` mit `not_an_image` oder `image_too_large`, löschen das Original und beenden den Job ohne Fehler. Storage-Fehler werden fünfmal mit Backoff wiederholt (ab 10 s, zusammen etwa 2,5 Minuten); im letzten Versuch setzt der Worker `processing_failed`. Dafür sagt `jobs.worker` jetzt jedem Lauf, ob er der letzte ist (`{ final }`)
  - Varianten, die vor einem Fehlschlag schon geschrieben wurden, bleiben am Upload vermerkt, damit das Aufräumen (A3) sie findet
  - AVIF wird an der Marke im `ftyp`-Kasten erkannt, auch als kompatible Marke; HEIC trägt `heic` und bleibt draußen
  - Die dominante Farbe kommt aus der kleinsten Variante (`sharp.stats().dominant`), als `#rrggbb`
  - `Image` liefert jede Variante mit Breite, Höhe und URL; `url`, `width` und `height` beschreiben die größte
  - Das Dashboard hat Texte für alle neuen Fehlercodes in DE und EN; `openapi:export` bekam Platzhalter für die S3-Variablen, die in Produktion jetzt Pflicht sind

**A3 – Verweise und Aufräumen** ✅
- `uploads.sync(ref, ids, { session })` und `uploads.dropRef(ref)` wie entschieden, in der Transaktion des Aufrufers; ein Upload, das nicht `ready` ist, ergibt `upload_not_ready`
- Täglicher Job auf `maintenance` wie entschieden, einmal über alle Instanzen; ein verpasster Lauf wird beim nächsten Start nachgeholt
- `pnpm --filter api uploads:reprocess [--purpose]` rechnet Varianten aus den Originalen neu (z. B. nach neuen Breiten)
- Tests: ein Bild in Entwurf und Version bleibt `attached`, bis beide es loslassen; `released` vor 6 und vor 8 Tagen; Wiederherstellen holt ein `released` zurück; ein im Aufräumen markiertes Upload lässt sich nicht mehr anhängen; ein fehlgeschlagenes Löschen hält die anderen nicht auf
- Umgesetzt:
  - Ein Verweis ist `<modul>:<id>[:<teil>]`, z. B. `page:<id>:draft`. `sync` prüft zuerst alle Ids und schreibt erst dann: Ein abgelehntes `sync` ändert nichts, auch ohne Transaktion. Unbekannte, fehlerhafte oder schon zum Löschen markierte Ids ergeben `upload_not_found`, nicht fertige `upload_not_ready`
  - Verweise entfernen ist ein einziges Pipeline-Update: Wer den letzten verliert, wird im selben Schritt `released` mit `releasedAt`. Ein neuer Verweis setzt `releasedAt` zurück
  - Das Aufräumen markiert mit `disposing`. Ab da lehnen `sync`, `images` und der Worker das Upload ab. Kann eine Datei nicht gelöscht werden, bleibt die Markierung, und der nächste Lauf versucht es erneut, auch wenn das Upload nach seinen Daten nicht mehr fällig wäre
  - Die Maintenance-Queue hat jetzt ein Register (`app.maintenance.register(task, pattern, run)`). Graph-Secret und Aufräumen melden sich dort an. Jeder Lauf merkt sich seine Zeit in Redis; liegt der letzte mehr als 25 Stunden zurück, holt der Worker ihn beim Start nach, einmal über alle Worker
  - `uploads:reprocess` schreibt die neuen Varianten unter einem neuen Zufallsteil, weil die alten Adressen für immer gecacht sein dürfen, und löscht die alten danach. Hat sich das Upload in der Zwischenzeit geändert, gehen die neuen Dateien wieder
  - Indexe für Verweise und Aufräumen legt das API beim Start an

**A4 – Dev-Verweis und Flow-Test** ✅
- `PUT /internal/v1/dev/image` (`user`): setzt das Bild der Dev-Seiten über `sync("dev:image", [id])`. Die Website liest es über `GET /public/v1/dev/image` (`anonymous`, bis Phase 3 die API-Keys bringt). Beide Routen gibt es nur außerhalb von Produktion
- Flow-Test mit API, Worker und S3-Fake: ankündigen, hochladen, abschließen, `ready`, verweisen, ersetzen, 7 Tage später gelöscht
- `openapi:export` und beide Clients aktuell
- Umgesetzt:
  - „Nur außerhalb von Produktion“ hätte die Routen auch im E2E-Build abgeschaltet, der mit `NODE_ENV=production` läuft. `DEV_ROUTES` entscheidet deshalb: ohne Angabe an, außer in Produktion. Playwright setzt `DEV_ROUTES=true`; die Produktion in Phase 6 setzt es nie, dort antworten die Routen 404
  - Dazu `GET /internal/v1/dev/image` für die Seite im Dashboard. Welches Bild gezeigt wird, steht in keiner eigenen Collection: Es ist das Upload mit dem Verweis `dev:image` (`uploads.imagesOf(ref)`)
  - Das öffentliche Dokument bekommt `PublicImage`, `Image` ohne die Upload-Id; Phase 3 nutzt es für die aufgelöste Page
  - Der Export schaltet `DEV_ROUTES` ein, damit Dashboard und Website Clients für ihre Dev-Seiten haben. Die Routen tragen das Tag „Dev“ und sagen, dass es sie in Produktion nicht gibt
  - Flow-Test `test/uploads-flow.test.ts`: ein nicht fertiges Bild wird abgelehnt, ein fertiges erscheint im öffentlichen API, ein zweites ersetzt es, das erste ist nach 6 Tagen noch da und nach 8 Tagen samt Dateien weg; im Log steht kein Schlüssel

### Dashboard (`apps/dashboard`, `D`)

**D1 – `ImageField`** ✅
- Komponente wie im Design: Klick und Drag-and-drop, Prüfung von Typ und Größe vorher, `PUT` mit Fortschritt, Warten auf `ready` mit wachsendem Abstand und Abbruch beim Verlassen, Vorschau aus der kleinsten passenden Variante
- Fehlercodes übersetzt; `storage_unavailable` erklärt, dass der S3-Dienst fehlt
- Seite `/dev/image-field`: Feld, Speichern über A4, das gespeicherte Bild mit allen Varianten und Maßen
- E2E: Upload einer Fixture bis zur Vorschau, falscher Typ, zu groß; die Seite in `tests/visual.spec.ts`
- Umgesetzt:
  - `src/lib/uploads/upload-image.ts` kündigt an, lädt per `XMLHttpRequest` mit Fortschritt hoch, schließt ab und fragt nach 250 ms, dann jeweils das 1,5-Fache, höchstens alle 2 s. Ein `AbortSignal` bricht jeden Schritt ab; das Feld bricht beim Verlassen der Seite ab. Lehnt der Bucket den `PUT` ab, gibt es den Client-Code `upload_rejected`
  - Während des Uploads zeigt das Feld die gewählte Datei, gezeichnet mit `createImageBitmap` auf ein `<canvas>`. Eine Object-URL in `src` meldete CodeQL als `js/xss-through-dom`; ausnutzbar war sie nicht, aber so erreicht keine aus der Datei gebildete Adresse die Seite
  - `ImageField` zeigt das Thumbnail aus der kleinsten Variante mit der Farbe als Hintergrund. „Entfernen“ fragt nicht nach, der Toast bietet „Rückgängig“. Neu gegenüber dem Design: Der Hinweis bei nicht erreichbarem Speicher hat „Erneut versuchen“, damit das Feld nicht gesperrt bleibt
  - Der Dateiauswahl liegt `accept` mit den vier Typen bei. Typ und Größe prüft das Feld vor dem Upload; die Grenzen stehen dafür auch im Dashboard (`IMAGE_TYPES`, `MAX_IMAGE_BYTES`)
  - `/dev/image-field` erscheint, wenn `/config.js` `devRoutes` meldet: im Dev-Server ohne Angabe an, in jedem Build nur mit `DEV_ROUTES=true`. Das E2E-Dashboard setzt es wie das E2E-API. Die Seite selbst ist englisch, wie `/dev/tokens`; das Feld spricht die Sprache des Nutzers
  - E2E `tests/image-field.spec.ts` in allen vier Geräten: Foto bis zu den Größen (das Thumbnail lädt ohne Session aus dem Bucket), Entfernen und Rückgängig, SVG und 30 MB + 1 Byte ohne einen Request, eine Textdatei als `.jpg` scheitert im Worker, Speichern (nur auf dem MacBook, weil es ein Dev-Bild gibt). Ein Test hält die Antwort von `complete` zurück und fotografiert den Zustand „Varianten werden erstellt“ in beiden Themes

### Website (`apps/web`, `packages/blocks`, `W`)

**W1 – `packages/blocks` und `Image`** ✅
- Paket mit `Image` wie entschieden, ohne Abhängigkeit zu Astro; Tests mit React-Rendering: `srcset` aufsteigend, `sizes` durchgereicht, `width`/`height` gesetzt
- Seite `/dev/image` rendert das Bild aus A4 in den Breiten Text, breit und voll; ohne Bild ein Hinweis
- E2E: Pro Referenz-Gerät lädt der Browser höchstens die nächstgrößere Variante (über `currentSrc`), kein Layout-Sprung, kein Überlauf
- Umgesetzt:
  - `@jg/blocks/image` exportiert `Image` und `IMAGE_SIZES`. Die freigegebenen `sizes` in `ch` hätten zu kleine Varianten gewählt: `sizes` rechnet `ch` und `rem` mit der Standardschrift des Browsers, nicht mit IBM Plex Mono. Dieselben Spalten stehen deshalb in rem (80ch = 48rem, 120ch = 72rem), dazu ab 2560px die um 125 % gewachsenen; das Website-Design-System ist nachgezogen
  - `color` ist `null` für Bilder mit Transparenz (`sharp.stats().isOpaque`): Die Fläche liegt als Hintergrund hinter dem Bild und schiene bei einem Logo dauerhaft durch, und ohne JavaScript lässt sie sich nach dem Laden nicht entfernen. Solche Bilder bleiben beim Laden leer. Das ändert `Image` im API und beiden Clients
  - Für `priority` setzt `Image` `fetchPriority="high"`; React 19 legt dafür selbst ein `<link rel="preload">` in den Kopf
  - Die Website scannt das Paket mit (`@source` in `global.css`), weil seine Klassen sonst fehlen würden
  - `/dev/image` steckt in jedem Build und antwortet mit 404, außer in `astro dev` oder mit `DEV_ROUTES=true` zur Laufzeit (`astro:env`). `/dev/status` und `/dev/tokens` bleiben nur in `astro dev`
  - Gefundener Fehler in A3: Zwei gleichzeitige `sync` desselben Verweises konnten beide Bilder behalten oder keines, auch in Transaktionen, weil jede die Uploads vor der Änderung der anderen liest. Jedes `sync` schreibt deshalb zuerst ein Dokument pro Verweis (`upload-refs`); zwei Transaktionen stoßen dort zusammen und MongoDB wiederholt eine. `PUT /dev/image` speichert in einer Transaktion. Ohne Transaktion bleibt das Rennen möglich; Phase 3 speichert Seiten deshalb immer in einer
  - E2E `tests/website-image.spec.ts` in allen vier Geräten: jede Breite lädt die passende Variante oder eine größer, der Platz steht schon, während die Bilder zurückgehalten werden, nur das erste lädt sofort

### E2E (`apps/e2e`, `E`)

**E1 – Ein Bild von der Dashboard-Seite bis zur Website** ✅
- Der S3-Container läuft in `compose.e2e.yml`
- Ablauf: Bild auf `/dev/image-field` hochladen und speichern, auf `/dev/image` der Website sehen, ersetzen, das alte ist `released`
- Beide Seiten in vier Geräten und beiden Themes
- Umgesetzt: `tests/user/image-flow.spec.ts` im Projekt `user`, allein nach allen anderen, weil die Geräte-Tests das Dev-Bild ebenfalls setzen. Nur über die Seiten: Foto im Dashboard wählen und speichern, die Website zeigt dasselbe Upload in allen drei Breiten, „Ersetzen“ und speichern, die Website zeigt das neue. Die Variante des alten liefert der Bucket weiter aus, weil es nur `released` ist; dass es nach 7 Tagen verschwindet, prüft der Flow-Test des API. Beide Seiten im gespeicherten Zustand in vier Geräten und beiden Themes (`onEveryDevice`)

## Reihenfolge

```
X1 ──────────────────────▶ D1 ─▶ E1
A1 ─▶ A2 ─▶ A3 ─▶ A4 ──────┘     ▲
             └──▶ W1 ─────────────┘
```

## Fertig, wenn

- [x] Ein Foto geht vom Dashboard direkt in den lokalen Bucket, das API sieht keine Datei
- [x] Die Varianten sind gedreht, ohne EXIF und GPS, nie größer als das Original
- [x] SVG, eine umbenannte Textdatei und ein zu großes Bild werden abgelehnt, mit verständlicher Meldung
- [x] Ein Bild mit zwei Verweisen bleibt, bis beide weg sind; ein freigegebenes wird frühestens nach 7 Tagen gelöscht und lässt sich bis dahin zurückholen
- [x] Die Website lädt pro Referenz-Gerät eine passende Variante, ohne Layout-Sprung
- [x] Ohne `S3_*` startet die Entwicklung, und Uploads antworten `storage_unavailable`
- [x] Jede Route antwortet `anonymous` und `user` wie deklariert
- [x] `pnpm check` und `pnpm e2e` sind grün, in vier Geräten, beiden Themes und beiden Sprachen. Die Dev-Seiten sind nur englisch; die englischen Texte von `ImageField` prüft die Typprüfung auf Vollständigkeit, visuell geprüft ist das Feld auf Deutsch, der Sprache des E2E-Nutzers
- [ ] Jeder Slice wurde geprüft und auf `develop` committet; ein PR von `develop` nach `main` ist offen

## Von dir benötigt

- **Vor D1:** Freigabe der Designs aus X1

Nicht nötig in dieser Phase: Zugang zum Hetzner-Bucket, eigene Domain für Bilder (Phase 6).
