# Phase 3 – Collections, Pages, Website-Rendering

Ziel: Im Dashboard entsteht eine Collection mit Eigenschaften, ihre Pages bekommen Metadaten und Blocks, und nach dem Veröffentlichen zeigt die Website sie unter ihren Slugs in beiden Sprachen, mit Navigation, SEO und Draft-Modus. Die Blocks werden in dieser Phase noch als einfache Formularliste gepflegt; Drag-and-drop, Live-Vorschau, Autosave und Versionshistorie im Dashboard bringt Phase 4. Siehe [plan.md](../plan.md#3--collections-pages-website-rendering), [app.md](../app.md#collections-und-pages), [ADR 0002](../adr/0002-monorepo-gemeinsame-blocks.md), [ADR 0004](../adr/0004-collections-singleton-multiton.md) und [ADR 0005](../adr/0005-uebersetzung-pro-feld.md).

Grundlage sind `Image`, `uploads.sync` und die Bild-Komponente aus [Phase 2](./2-uploads-media.md) und das Modul `api-keys` aus [holzhacker](../../../holzhacker/holzhacker-docs/phases/2-organisation-core.md). Ganz neu sind `packages/content`, die Block-Registry, Collections, Pages und die Routen der Website.

## Entscheidungen dieser Phase

### Inhalte

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| `packages/content` | `Localized<T>`, die Prüfung der Vollständigkeit, Slug-Regeln, die Schemas von Metadaten und Eigenschaften, die Markdown-Pipeline und das Register der Modul-Tabs. Abhängig nur von zod und der Markdown-Bibliothek, ohne React und ohne Astro | API, Dashboard und Website prüfen mit demselben Code; das Dashboard zeigt fehlende Felder, bevor das API sie ablehnt |
| Vollständigkeit | `missingFields(schema, value)` liefert die unvollständigen Felder mit Pfad, Sprache und Grund (`translation` oder `required`), z. B. `blocks.3.alt.en`. Ein `Localized`-Feld ist vollständig, wenn beide Sprachen nach `trim` nicht leer sind; optionale Felder sind vollständig, wenn beide leer sind | [ADR 0005](../adr/0005-uebersetzung-pro-feld.md): Veröffentlichen erst mit beiden Sprachen. Dieselben Pfade markieren im Dashboard die Felder |
| Pflichtfelder | Ebenfalls Pflicht zum Veröffentlichen: der Titel, der Alt-Text jedes Bilds (Bild-Block, Galerie, Bilder im Markdown), der Text einer Überschrift, Label und URL eines Link-Buttons. Die Prüfung liefert sie mit denselben Pfaden. Ein leerer Block ohne Pflichtfeld (Markdown, Galerie ohne Bilder) wird nicht gerendert | Leere Alt-Texte sollen nicht still durchrutschen; ein Button ohne Ziel ist ein Fehler, kein Stil |
| Slugs | `a-z`, `0-9` und `-`, 1 bis 80 Zeichen, pro Sprache. Eindeutig: Collections untereinander, mit den Modul-Tabs und mit reservierten Pfaden (`en`, `dev`, `health`, `preview`, `sitemap.xml`, `robots.txt`, `_astro`, Rechtstexte); Unterseiten innerhalb ihrer Collection. Ein Vorschlag entsteht aus dem Titel (`ä` → `ae`) | Ein Pfad gehört genau einer Seite; Modul-Tabs und Rechtstexte haben feste Slugs im Code |
| Alte Slugs | Collection `slug-history`: ein Eintrag pro altem Pfad mit Sprache, Ziel (Page oder Collection) und Datum. Er entsteht, wenn sich der **veröffentlichte** Slug einer Page ändert (Slugs nur im Entwurf zählen nicht) oder der Slug einer Collection, die schon erreichbar war. `resolve` sucht erst die aktuellen Pfade, dann die Historie, und liefert `redirect` auf den heutigen Pfad: keine Ketten, ein alter Collection-Slug leitet auch ihre Unterseiten um, ein zurückgenommenes, gelöschtes oder ausgeblendetes Ziel ergibt 404. Die Website antwortet mit 301 | Geteilte Links und Suchmaschinen verlieren nichts. Phase 6 schreibt die alten v2-URLs in dieselbe Historie |
| Konflikte mit alten Slugs | Die Eindeutigkeit prüft nur aktuelle Slugs. Nimmt eine Seite einen alten Slug, wird dessen Eintrag gelöscht; die neue Seite gewinnt | Die Historie blockiert nie. Die 301 kommt mit `Cache-Control: no-cache` (im Draft-Modus `private, no-store`), damit ein Browser sie nach einer Wiederverwendung nicht weiter befolgt und keine Schleife entsteht |
| Modul-Tabs | Ein Register in `packages/content`: Key, Slug pro Sprache, ob es in der Navigation erscheinen kann. Home ist fest am Rand, Quiz erscheint nie. Bis Phase 5 die Module baut, führen ihre Einträge auf die 404-Seite, wie heute | Modul-Tabs sind im Code definiert ([app.md](../app.md#collections-und-pages)); API und Website kennen dieselben Slugs |
| Collection | Key (unveränderlich), Label, Slug, Typ `singleton` oder `multiton` (unveränderlich), Sichtbarkeit. Multiton zusätzlich Beschreibung (Markdown), Eigenschaften, Listen-Einstellungen und Vorlagen. Einstellungen gelten sofort, ohne Entwurf, und brauchen beide Sprachen zum Speichern | Die Collection ist Struktur, kein Inhalt; ein zweiter Entwurfsstand für sie wäre doppelte Logik |
| Singleton | Mit der Collection entsteht ihre eine Page; sie hat keinen eigenen Slug und kein Datum, Sortierung oder Teaser. Gelöscht wird sie nur mit der Collection | [ADR 0004](../adr/0004-collections-singleton-multiton.md) |
| Löschen | Eine Collection nur ohne Unterseiten (`collection_not_empty`); ein Singleton samt seiner Page. Eine Unterseite wird nach Rückfrage endgültig gelöscht, mit Entwurf, veröffentlichtem Stand und Versionen; ihre Uploads werden `released` und bleiben 7 Tage | [app.md](../app.md#collection); die 7 Tage aus Phase 2 sind das Fenster für Fehler |
| Eigenschaften | Typen `text`, `select`, `date`, `url`, `number`, `boolean` und `image`. `text` und die Optionen von `select` können `translatable` sein. Optionen haben eine feste Id, ein Label und eine Signalfarbe (`red`, `red-soft`, `green`, `green-soft`, `neutral`, `muted`); Labels und Farben lassen sich ändern. Der Typ einer Eigenschaft ist unveränderlich. Wird eine Eigenschaft oder Option gelöscht, verschwinden ihre Werte aus den Entwürfen; der veröffentlichte Stand zeigt sie ab da nicht mehr | |
| Eigenschaft `image` | Wert ist eine Upload-Id, aufgelöst `Image`; nicht übersetzbar. Die Listen-Einstellung „Kartenbild“ wählt eine `image`-Eigenschaft, ohne Auswahl gilt die erste (`cardImageOf`): Kacheln und Streifen zeigen sie, ohne Wert das Titelbild, und der Kopf der Unterseite zeigt dasselbe Bild als Logo neben dem Titel. Alt-Text ist dort `""`, weil der Titel daneben steht. Der Block Eigenschaft bietet `image` nicht an; dafür gibt es den Bild-Block | Das Design zeigt auf den Kacheln „die Logo-Eigenschaft, sonst das Titelbild“, und v2 hat ein Logo pro Projekt. Ein festes Metadatum `logo` stünde auch an Singletons und erlaubte nur ein Bild. SVG-Logos aus v2 rechnet die Migration in Phase 6 in PNG um |
| Werte | Eigenschaftswerte gehören zur Page und haben Entwurf und veröffentlichten Stand wie die Blocks. Keine Pflicht-Eigenschaften; ein leerer Wert erscheint nirgends | Ein Status ändert sich mit dem Inhalt; Pflichtfelder bräuchten Regeln für bestehende Seiten |
| Listen-Einstellungen | Sortierung `manual`, `date` (Veröffentlichungsdatum, neueste zuerst) oder eine Eigenschaft vom Typ `select` (Reihenfolge der Optionen), `date` oder `number`, jeweils mit Richtung. Bis zu drei Eigenschaften auf den Karten (nicht `image`), eine `image`-Eigenschaft als Kartenbild, optional eine `select`-Eigenschaft als Filter | [app.md](../app.md#collection) |
| Page | Metadaten wie in [app.md](../app.md#page): Titel und Slug (lokalisiert), Teaser, Titelbild, Veröffentlichungsdatum, Sortierung, SEO-Titel, SEO-Beschreibung, OG-Bild. Teaser und SEO-Texte sind lokalisiert und optional; ohne SEO-Beschreibung gilt der Teaser. Das Datum ist ohne Angabe der Tag der ersten Veröffentlichung | Übersicht, Sitemap und SEO haben so verlässliche Daten ([ADR 0004](../adr/0004-collections-singleton-multiton.md)) |
| Speichern | Der Entwurf wird als Ganzes gespeichert (`PUT …/draft`) mit `revision`; ist sie veraltet, antwortet das API `page_conflict` und das Dashboard lädt neu. Kein Autosave in dieser Phase | Zwei Tabs dürfen sich nicht still überschreiben; Autosave in Phase 4 nutzt dieselbe Route |
| Veröffentlichen | Prüft die Vollständigkeit (`page_incomplete` mit den Pfaden), kopiert den Entwurf in den veröffentlichten Stand und legt eine Version an, in einer Transaktion mit `uploads.sync` für `page:<id>:published` und `page-version:<id>`. Ist der Entwurf unverändert, entsteht keine neue Version | [app.md](../app.md#page); Phase 2 verlangt für `sync` eine Transaktion |
| Versionen | Höchstens 20 pro Page. Die 21. löscht das Veröffentlichen in derselben Transaktion und gibt ihre Uploads frei, statt eines nächtlichen Jobs | Die Grenze gilt dann immer, und es gibt einen Job weniger. Ändert [app.md](../app.md#page) |
| Zurücknehmen | „Veröffentlichung zurücknehmen“ nur für Unterseiten, im Menü des Kopfs mit Rückfrage („Die Seite verschwindet von der Website. Entwurf und Versionen bleiben.“). Das API setzt den veröffentlichten Stand auf `null` und ruft `uploads.dropRef("page:<id>:published")`; Bilder darin halten die Versionen weiter fest. Audit und Purge. Der Zustand ist danach „Entwurf“. Die Website antwortet 404, die Unterseite fehlt in Übersicht und Sitemap, ihre alten Slugs leiten nicht mehr um; im Draft-Modus bleibt sie sichtbar. Wieder veröffentlichen ist ein normales Veröffentlichen, das Datum bleibt das der ersten Veröffentlichung. Ein Singleton nimmt man über die Sichtbarkeit seiner Collection zurück | Ohne das müsste man eine Unterseite löschen, um sie zu verstecken. Ein eigener Switch „sichtbar“ wäre ein zweites Konzept für dasselbe; ein vierter Zustand weichte das Vokabular des Designs auf |
| Vorlagen | Eine Vorlage ist ein Name und eine Block-Liste an der Collection. API in dieser Phase (anlegen, ändern, löschen, „Unterseite aus Vorlage“), die Pflege im Dashboard kommt mit Phase 4 | [plan.md](../plan.md#4--seiteneditor) |
| Audit | Collection anlegen, ändern, löschen; Page veröffentlichen, zurücknehmen, löschen; Version wiederherstellen; API-Key anlegen und widerrufen | [app.md](../app.md#logging-audit-alerting) |

### Blocks und Markdown

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Registry | `packages/blocks/src/<typ>/` mit `schema.ts` (gespeicherte Form, zod) und `render.tsx` (aufgelöste Form, eine Sprache); `registry.ts` listet die 9 Typen mit Icon und Label. Ein Block hat eine feste `id` (für Anker, Auswahl im Editor und Drag-and-drop) | [app.md](../app.md#blocks-v1) |
| Editor-Formulare | In dieser Phase im Dashboard (`src/components/blocks/`), weil sie dessen shadcn-Komponenten brauchen. Ob sie als `editor.tsx` nach `packages/blocks` wandern, entscheidet Phase 4 mit den Formularen aus den Schemas | `packages/blocks` soll nicht vom Dashboard abhängen |
| Spalten | 2 oder 3 Spalten, jede mit einer Block-Liste ohne Spalten; das Schema verbietet die zweite Ebene | [CONTEXT.md](../CONTEXT.md#beziehungen) |
| Eigenschaft | Verweist auf die Id einer Eigenschaft; nur in Unterseiten und Vorlagen von Multitons erlaubt. Zeigt auf eine gelöschte Eigenschaft nichts an | Der Block lebt länger als manche Eigenschaft |
| Markdown-Pipeline | unified mit remark-gfm und rehype-sanitize, in `packages/content`. Erlaubt: Überschriften, Absätze, Listen, Links, Zitate, Code, Tabellen, Bilder; kein HTML im Markdown. Bilder nur als `upload:<id>`, aufgelöst zu `<img>` mit `srcset`, `width`, `height` und Farbe; Links nach außen mit `rel="noopener noreferrer"`. `markdownUploads(source)` liefert die Ids für `uploads.sync` | Markdown kommt nur vom Nutzer, wird aber als HTML ausgeliefert; Sanitizing schützt auch vor einem kompromittierten Dashboard |
| Anker | Überschrift-Blocks und Markdown-Überschriften bekommen eine Id aus ihrem Text, pro Sprache und pro Page eindeutig (`-2`, `-3`) | Die aufgelöste Page enthält die fertigen Ids; der Renderer rechnet nichts |
| Galerie | Raster und Karussell ohne JavaScript; die Lightbox ist ein `<dialog>` mit einem kleinen Skript der Website. Ohne JavaScript öffnet ein Klick die größte Variante | Renderer sind reine React-Komponenten ([app.md](../app.md#blocks-v1)); eine Island für einen Dialog lohnt nicht |
| Nicht in dieser Phase | Inhaltsverzeichnis, Fokuspunkt und Zuschnitt, Paste und Drag-and-drop von Bildern in Markdown | Phase 4 bzw. später |

### API

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| API-Keys | Wie holzhacker: `jg_` + 32 Zufallsbytes in base64url, einmal angezeigt; gespeichert werden Name, SHA-256-Hash, Präfix und `lastUsedAt` (höchstens alle 5 Minuten geschrieben). Widerrufen löscht. Jede Route unter `/public/v1` verlangt `x-api-key` (Zugriff `consumer`), auch Status und die Dev-Routen; sonst 401 `api_key_invalid`. 600 Anfragen pro Key und Minute | [app.md](../app.md#api) und Befund 2 in [analyse.md](../analyse.md#2-der-public-api-key-steht-im-browser-bundle). Phase 2 hat `GET /public/v1/dev/image` bis hierher offen gelassen |
| Key für Entwicklung und E2E | `pnpm --filter api api-keys:create <name>` legt einen Key an und gibt ihn einmal aus; lokal kommt er nach `apps/web/environments/.env.development` als `API_KEY`. Das E2E-API legt beim Start einen Key aus `E2E_API_KEY` an, das es in Produktion nicht gibt | Ein frischer Clone braucht einen Schritt; E2E und CI brauchen keinen |
| Aufgelöste Page | `GET /public/v1/resolve?path=/projekte/personal-v2` liefert für einen Pfad die Art (`singleton`, `overview`, `subpage`, `redirect`, `not_found`), die Page in **einer** Sprache mit aufgelösten Bildern, gerendertem Markdown, Anker-Ids und Eigenschaften mit Namen und Labels, dazu die Pfade in beiden Sprachen und die Navigation. Die Übersicht liefert die Liste schon sortiert und gefiltert | Ein Datenpfad und eine Anfrage pro Seite ([ADR 0002](../adr/0002-monorepo-gemeinsame-blocks.md)); welche Seite zu einem Pfad gehört, entscheidet nur das API |
| Weitere öffentliche Routen | `GET /public/v1/navigation` (für 404 und Modul-Tabs) und `GET /public/v1/sitemap` (alle veröffentlichten Pfade mit Alternativen und `lastmod`) | Seiten ohne Page brauchen trotzdem Navigation und Sprachumschalter |
| Draft-Modus | „Im Web ansehen“ holt `POST /internal/v1/preview-tokens`: zufällig, 1 Stunde gültig, gehasht in Redis. Die Website tauscht `/preview?token=…` gegen ein Cookie (`HttpOnly`, `SameSite=Lax`, 1 Stunde) und leitet ohne Token weiter. Mit `x-preview-token` liefert das API Entwürfe aller Pages, ausgeblendete Collections und neue Unterseiten | Ein Token gilt für alle Entwürfe, damit man von der Unterseite zur Übersicht gehen kann. `?token=` ist im Log bereits geschwärzt |
| Cache der Website | Antworten des API bleiben 60 Sekunden im Speicher der Website, Entwürfe nie. Ist das API nicht erreichbar, liefert die Website bis zu 24 Stunden alte Antworten | [app.md](../app.md#website); ein Neustart des API soll die Website nicht ausfallen lassen |
| Purge | Veröffentlichen, Zurücknehmen, Löschen und Änderungen an Collections und Navigation stellen einen Job in die neue Queue `website`; der Worker ruft `POST /purge` der Website mit einem HMAC aus `WEBSITE_PURGE_SECRET` auf, mit Debounce von 2 Sekunden und Wiederholung. Geleert wird der ganze Cache | Eine Seite hängt an Navigation und Übersicht; den ganzen Cache zu leeren ist bei dieser Größe billiger als Abhängigkeiten zu verfolgen. Ändert die Queue-Liste in [app.md](../app.md#api) |
| OG-Bild | Jedes `image`-Upload bekommt zusätzlich eine Variante `og` als JPEG, 1200 × 630, beschnitten mit `sharp.strategy.attention`. Die Bucket-Policy gibt dafür auch `.jpg` frei; Originale haben weiter keine Endung. Bestehende Uploads rechnet `uploads:reprocess` nach | Nicht jeder Crawler kann WebP; Phase 2 hat das OG-Format hierher verschoben |
| Nicht in dieser Phase | Versionshistorie im Dashboard, Autosave, Live-Vorschau, Pflege der Vorlagen, Redirects für alte v2-URLs, Medienübersicht | Phase 4 bzw. 6 |

### Website

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Routen | Eine Catch-all-Route pro Sprache (`[...path].astro`, `en/[...path].astro`) fragt `resolve` und rendert Singleton, Übersicht oder Unterseite; Home, Modul-Tabs, Rechtstexte und `/dev/*` bleiben eigene Routen. `PATHS` in `src/i18n/routes.ts` weicht dem Register aus `packages/content` | Slugs kommen aus dem Dashboard; feste Routen gehen in Astro vor |
| Navigation und Footer | Aus `navigation` bzw. `resolve`; der Sprachumschalter nutzt die Pfade der aufgelösten Page, ohne Gegenstück Home | [app.md](../app.md#navigation) |
| Übersicht | Kacheln unter lg, Streifen ab lg wie im Design; das Blättern der Streifen ist ein kleines Skript, ohne JavaScript scrollt die Reihe. Der Filter ist eine Reihe von Links mit `?filter=<option>`, gerendert auf dem Server; er zeigt nur Optionen mit veröffentlichten Unterseiten und entfällt bei höchstens einer | [Website-Design-System](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX); Filter funktioniert ohne JavaScript und lässt sich teilen |
| SEO | `<title>`, Beschreibung, Canonical, `hreflang` mit `x-default`, OG- und Twitter-Tags mit der `og`-Variante (OG-Bild, sonst Titelbild). JSON-LD: `Person` und `WebSite` auf Home, `CreativeWork` mit `author`, `datePublished`, `dateModified` auf Unterseiten, `BreadcrumbList` auf Unterseiten. `sitemap.xml` mit `xhtml:link`-Alternativen, `robots.txt` mit Verweis darauf | [app.md](../app.md#website), Befund 3 in [analyse.md](../analyse.md#3-die-spa-ist-für-seo-ungeeignet) |
| Draft-Modus | Ein Hinweis-Streifen „Entwurf“ mit „Beenden“; `X-Robots-Tag: noindex` und `Cache-Control: private, no-store` | Ein Entwurf darf weder in Suchmaschinen noch in einen Cache |
| Fehler | Unbekannter Pfad 404 mit Status 404; API nicht erreichbar und kein Cache: Fehlerseite mit 503 | Eine echte 404 ([app.md](../app.md#website)) |

### Dashboard

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Sidebar | Bereich „Inhalte“ mit jeder Collection (Multitons mit Anzahl der Unterseiten) und „Collection anlegen“; „Einstellungen“ bekommt Navigation und API-Keys. „Medien“ aus dem Design von Phase D entfällt, weil es keine Medienübersicht gibt ([Phase 2](./2-uploads-media.md)). Auf iPhone und iPad öffnet „Inhalte“ die Liste der Collections | [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS), `PageCollection` und `PageNavigation` |
| Collection | Multiton: Liste der Unterseiten mit Zustand (Entwurf, Veröffentlicht, Geändert) und Status wie `PageCollection`; Singleton öffnet direkt seine Page. Einstellungen in Tabs: Allgemein (mit der Beschreibung der Übersicht), Eigenschaften, Liste | Die Beschreibung gilt sofort wie Label und Slug; im Design aus Phase D stand sie auf der Collection-Seite |
| Anlegen | „Collection anlegen“ fragt nach Typ, Label und Slug; „Unterseite anlegen“ nach Titel in beiden Sprachen und, wenn die Collection Vorlagen hat, nach der Vorlage. Slug und Schlüssel entstehen aus dem Text | Keine Seiten mit Platzhalter-Slug |
| Page | Kopf mit Titel, Zustand, Speichern, Verwerfen, Veröffentlichen und „Im Web ansehen“; Tabs „Inhalt“ (Blocks) und „Einstellungen“ (Metadaten, Eigenschaften, SEO). Blocks als Liste von Formularen mit Hoch, Runter, Duplizieren und Löschen. Fehlende Übersetzungen zählt der Kopf, die Felder tragen den `warning`-Punkt wie `LocalizedField`. Unter dem Slug steht „Leitet weiter von: …“ mit „Entfernen“ pro altem Pfad; in den Einstellungen einer Collection ebenso. Unter md bleibt „Speichern“ als Icon-Button in der Leiste, „Im Web ansehen“ wandert ins Menü |
| Ungespeichertes | Verlassen mit ungespeicherten Änderungen fragt nach. Zusätzlich liegt der ungespeicherte Stand mit `revision` in `localStorage` und wird beim nächsten Öffnen angeboten („Ungespeicherte Änderungen von 14:32“); nach dem Speichern wird er gelöscht | Bis zum Autosave in Phase 4 soll ein geschlossener Tab keine Arbeit kosten |
| Löschen | Blocks und alte Weiterleitungen ohne Rückfrage, mit „Rückgängig“ im Toast. Eigenschaften, Optionen, Unterseiten, Collections und API-Keys fragen nach | Was nur im Entwurf steckt, lässt sich ohnehin verwerfen |
| Signalfarben | Die Farben der Status-Punkte kommen im Dashboard aus `packages/tokens` (`signal-*`), dieselbe Quelle wie die Website | Wählt man im Dashboard eine Farbe, muss sie der Website entsprechen | Plan: „Blocks vorerst als einfache Formularliste“; die Formulare sind dieselben, die Phase 4 im Inspector zeigt |
| Navigation | Sortierbare Liste mit dnd-kit und Tastatur, Switch pro Eintrag, Home gesperrt | `PageNavigation`; dnd-kit kommt damit schon in dieser Phase |
| Markdown-Feld | Ein `Textarea` mit Monospace; Bilder darin über `UploadDropzone`, das `![](upload:<id>)` an der Cursor-Position einfügt | Der Editor ist der Spike zu Beginn von Phase 4 |

### Fehlercodes

| Code | Status | Wann |
| --- | --- | --- |
| `api_key_invalid` | 401 | Kein, ein unbekannter oder ein widerrufener Key |
| `collection_not_found` | 404 | Unbekannte Collection |
| `collection_not_empty` | 409 | Multiton mit Unterseiten löschen |
| `page_not_found` | 404 | Unbekannte Page |
| `page_conflict` | 409 | `revision` des Entwurfs ist veraltet |
| `page_incomplete` | 422 | Veröffentlichen mit fehlenden Übersetzungen oder leeren Pflichtfeldern; `data.missing` nennt die Pfade |
| `slug_taken` | 409 | Slug in einer Sprache schon vergeben oder reserviert; `data.locale` nennt sie |
| `property_not_found` | 422 | Wert oder Block für eine unbekannte Eigenschaft |
| `template_not_found` | 404 | Unbekannte Vorlage |
| `version_not_found` | 404 | Unbekannte Version |
| `preview_token_invalid` | 401 | Abgelaufenes oder unbekanntes Preview-Token |

### Ports und Umgebung

| Variable | App | Zweck |
| --- | --- | --- |
| `API_KEY` | Website | Key für `/public/v1` |
| `WEBSITE_URL` | API, Worker | Ziel des Purge-Webhooks, Links „Im Web ansehen“ |
| `WEBSITE_PURGE_SECRET` | Worker, Website | HMAC des Purge-Webhooks, mindestens 32 Zeichen |
| `E2E_API_KEY` | API (nur E2E) | Key, den das E2E-API beim Start anlegt |

## Slices

Jeder Slice ist ein Commit auf `develop`. Du prüfst ihn, bevor er committet wird. Die Dashboard- und Website-Slices brauchen X1 bzw. X2 und die jeweiligen API-Slices.

### Design (`X`)

**X1 – Website**
- Prüfen, was das [Website-Design-System](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX) schon zeigt (alle 9 Blocks, Übersicht, Unterseite, Navigation, Footer); ergänzen:
  - Singleton-Page
  - Übersicht ohne Unterseiten, mit Filter, mit mehr Streifen als auf eine Seite passen
  - Farbfläche in den eingeklappten Streifen, deren Bilder grau sind (offen aus Phase 2)
  - Kopf der Unterseite mit Logo aus dem Kartenbild, ohne Titelbild und ohne Kartenbild
  - Galerie mit geöffneter Lightbox
  - Hinweis-Streifen im Draft-Modus, Fehlerseite bei nicht erreichbarem API
- Prüfung: alle Zustände in den vier Referenz-Geräten und beiden Themes; **du gibst sie frei, bevor W3 beginnt**
- Umgesetzt und freigegeben:
  - Neue Karten: Singleton, Übersicht mit Filter, Übersicht ohne Unterseiten, Kopf einer Unterseite, Lightbox der Galerie, Draft-Modus, Fehlerseite (503, dieselbe Form wie 404)
  - Filter: Link-Buttons „alle“ und jede Option mit Status-Punkt, aktiv `accent` mit `aria-current="true"`; bricht um statt seitlich zu scrollen. Nur Optionen mit veröffentlichten Unterseiten erscheinen; ein alter Link auf eine leere Option zeigt den leeren Zustand mit „alle zeigen“
  - Streifen: Der Graustufen-Filter liegt auf der ganzen Fläche, damit auch die Farbe beim Laden grau ist (offen aus Phase 2). Die Chevrons stehen außerhalb der scrollenden Box (`.jg-strips-row`); ohne JavaScript scrollt die Reihe. Übersichts-Streifen gehören damit zu den Boxen, die seitlich scrollen dürfen ([app.md](../app.md#referenz-geräte))
  - Kopf der Unterseite: Logo aus dem Kartenbild, Datum und die Karten-Eigenschaften; ohne Kartenbild entfällt die Logo-Spalte
  - Galerie: Jedes Bild ist ein Link auf die größte Variante. Die Lightbox zeigt beim Laden keine Farbe, weil sie bei `contain` neben dem Bild stünde
  - Draft-Modus: invertierter Streifen über der Navigation, „entwurf · sichtbar bis <uhrzeit>“ (Europe/Berlin, vom Server gerendert) und „beenden“
  - Fehlerseite 503: Die Navigation zeigt nur Home, weil ihre Einträge vom API kommen
  - Optionen einer Auswahl-Eigenschaft tragen eine Signalfarbe (`Status` im Design-System)

**X2 – Dashboard**
- Prüfen, was das [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS) zeigt (`PageCollection`, `PageNavigation`, `BlockList`, `LocalizedField`, `PageEditor`); ergänzen:
  - Sidebar mit Collections, leere Inhalte
  - Collection anlegen (Dialog), Einstellungen mit Allgemein, Eigenschaften (Typen, Optionen, übersetzbar) und Liste
  - Page mit Tabs „Inhalt“ und „Einstellungen“, Block-Formulare aller 9 Typen, Markdown-Feld mit Bild, fehlende Übersetzungen, Konflikt beim Speichern, alte Slugs mit „Entfernen“
  - Veröffentlichen, Verwerfen, Zurücknehmen, Löschen (Dialoge)
  - API-Keys: Liste, anlegen mit einmaliger Anzeige, widerrufen
- Prüfung wie X1; **du gibst sie frei, bevor D1 beginnt**
- Umgesetzt und freigegeben:
  - Neue Seiten: Collection-Einstellungen (Eigenschaften), Unterseite mit Tab Inhalt (MacBook) und Tab Einstellungen (iPhone), API-Keys, Inhalte (iPhone)
  - Neue Karten: `CollectionGeneral` (mit der Beschreibung der Übersicht), `CollectionList`, `CollectionCreate`, `BlockForms` (alle 9), `MarkdownField`, `PageDialogs`, `ApiKeyDialogs`, `SaveStates`, `EmptyStates`
  - Optionen einer Auswahl wählen eine Signalfarbe; die sechs `signal-*` sind Tokens im Dashboard-Design-System mit den Werten der Website
  - Leiste der Page: „Speichern“ (outline) neben „Veröffentlichen“; unter md als Icon-Button, „Im Web ansehen“ im Menü. Speicherstatus „Nicht gespeichert“ in `warning`
  - Ungespeicherter Stand im Browser mit Hinweis „Ungespeicherte Änderungen von <uhrzeit>“, „Wiederherstellen“ und „Verwerfen“
  - „Noch nicht vollständig“ listet fehlende Übersetzungen und leere Pflichtfelder mit „Zum Feld“
  - Die Beschreibung der Übersicht ist von der Collection-Seite in die Einstellungen (Allgemein) gezogen; „Medien“ in der Sidebar ist durch „API-Keys“ ersetzt

### Pakete (`packages/content`, `packages/blocks`, `P`)

**P1 – `packages/content`**
- `Localized<T>`, `localized(schema)`, `missingFields`, Slug-Regeln und Vorschlag, Register der Modul-Tabs, reservierte Pfade
- Schemas für Metadaten, Eigenschafts-Definitionen und -Werte, Listen-Einstellungen
- Tests: Vollständigkeit mit verschachtelten Blocks, leere optionale Felder, Slugs mit Umlauten, jede Kollision mit Modul-Tabs und reservierten Pfaden
- Umgesetzt:
  - Die Schemas beschreiben einen Entwurf, Texte dürfen leer sein. `missingFields(schema, value)` prüft fürs Veröffentlichen fehlende Übersetzungen und Pflichtfelder in einem Durchgang und meldet Pfad, Sprache und Grund (`translation`, `required`); ein lokalisiertes Pflichtfeld ohne Text meldet beide Sprachen. Die Felder sind über ein eigenes zod-Registry markiert (`localized(…, { required })`, `requiredText`), das `.optional()` und `.nullable()` übersteht; OpenAPI-Ids gehören deshalb an die umgebenden Objekte, nicht an ein Feld
  - Das Register der Modul-Tabs kennt auch die Rechtstexte (`footer`) und das Quiz (`hidden`, Slugs `wer-hat-gefragt` und `cause-nobody-asked` wie die Route aus v2). Reserviert sind `en`, `dev`, `health`, `preview`, `purge`, `api` und seit dem Quiz `quiz` (`/quiz/round`); Pfade wie `sitemap.xml` können ohnehin keine Slugs sein
  - Optionen einer Auswahl haben immer ein lokalisiertes Label; ohne `translatable` schreibt das Dashboard denselben Text in beide Sprachen. Text-Werte sind mit `translatable` lokalisiert, sonst ein String
  - `pruneValues` passt die Werte an geänderte Definitionen an: gelöschte Eigenschaften und Optionen fallen weg, ein Text behält seine Worte, wenn `translatable` umgeschaltet wird. `pruneListSettings` entfernt Verweise auf gelöschte Eigenschaften, eine Sortierung danach fällt auf das Datum zurück
  - Neue Multitons sortieren nach Datum, neueste zuerst (`DEFAULT_LIST_SETTINGS`)
  - Grenzen: Titel 120, Teaser 300, SEO-Titel 70, SEO-Beschreibung 160 Zeichen; Name einer Eigenschaft und Label einer Option 60, Text-Wert 200; höchstens 30 Optionen
  - Abdeckung 100 % für Zeilen, Zweige und Funktionen

**P2 – Markdown-Pipeline**
- `renderMarkdown(source, { images, language, siteUrl, anchors, idPrefix })` → sicheres HTML mit Anker-Ids; `markdownUploads(source)`
- Tests: `<script>`, `javascript:`-Links und rohes HTML verschwinden; `upload:<id>` wird zu `<img>` mit `srcset`; ein unbekanntes Upload fällt weg; doppelte Überschriften bekommen `-2`; Tabellen bleiben
- Umgesetzt:
  - Die Pipeline liegt in `packages/content` (`markdown.ts`, `anchors.ts`): remark mit GFM, `rehype-sanitize` mit dem Schema von GitHub, danach erst Bilder, Anker, Link-Ziele und Tabellen-Boxen, damit nichts aus dem Markdown sie fälschen kann
  - Überschriften rücken eine Ebene tiefer (`#` wird `<h2>`), weil der Seitentitel das einzige H1 ist; `######` bleibt `<h6>`
  - Bilder nur aus `upload:`; auch Verweise (`![Logo][logo]` mit `[logo]: upload:<id>`) zählen. Ein fremdes oder unbekanntes Bild fällt weg. `sizes` ist die 80ch-Spalte wie `IMAGE_SIZES.text`, die Farbe steht als Hintergrund, außer bei Transparenz
  - Links auf andere Hosts als `WEBSITE_URL` öffnen in einem neuen Tab mit `rel="noopener noreferrer"`; eigene und relative Links nicht
  - Tabellen stehen in einer Box mit `data-scroll-x`, die die Prüfung auf Überlauf in den E2E-Tests schon kennt
  - Fußnoten bleiben erlaubt, mit Beschriftung in der Seitensprache. Jeder Markdown-Block bekommt ein eigenes `idPrefix` (die Block-Id), sonst trügen zwei Blocks mit `[^1]` dieselben Ids. `rehype-sanitize` setzt kein zweites Präfix, weil ohne rohes HTML niemand eigene Ids setzen kann
  - Überschrift-Blocks und Markdown einer Page teilen sich `createAnchors(language)`; leere Überschriften heißen `abschnitt` bzw. `section`
  - `localizedMarkdown()` lässt `missingFields` Bilder ohne Alt-Text melden (Grund `image_alt`, pro Sprache)

**P3 – Registry und Blocks**
- Registry, Schemas und Renderer der 9 Blocks mit den Styles aus dem Design-System; Spalten mit einer Ebene, Eigenschaft nur in Multitons
- Seite `/dev/blocks` der Website: jeder Block mit Beispieldaten, ohne API
- Tests mit React-Rendering pro Block; eine zweite Ebene Spalten wird abgelehnt; externe Links tragen `rel`
- Umgesetzt:
  - Jeder Typ in `packages/blocks/src/<typ>/` mit `schema.ts` und `render.tsx`. Zum Schema gehört auch `resolve`: Der Block selbst weiß, wie er in einer Sprache aussieht. So lösen API (A5) und später die Vorschau (Phase 4) mit demselben Code auf
  - Exporte ohne React (`@jg/blocks/schema`, `@jg/blocks/registry`) für API und Dashboard, mit React (`@jg/blocks/render`) für Website und Vorschau
  - Ein Block, der nichts zu zeigen hat, fällt beim Auflösen weg (leerer Markdown, unbekanntes Upload, Eigenschaft ohne Wert); eine leere Spalte behält ihren Platz. Leere Zeilen und Spalten einer Tabelle entfallen
  - Pflicht zum Veröffentlichen: das Bild eines Bild-Blocks, dazu die Felder aus den Entscheidungen. `required()` in `packages/content` gilt dafür für jedes Feld, nicht nur für Text, und auch innerhalb von `.optional()`
  - Link-Buttons erlauben `https`, `http`, `mailto` und Pfade der Website (`/kontakt`); `//host`, `javascript:` und relative Pfade ohne `/` nicht
  - Eigenschaften zeigt `displayProperty` (in `packages/content`): Auswahl als Status, URL als Link, Datum, Zahl, Ja/Nein und Text als `name wert` in der Seitensprache. `PropertyValue` rendert das, auch für Kacheln und Kopf der Unterseite
  - Die Galerie verlinkt jedes Bild auf seine größte Variante (`data-lightbox`); das Karussell blättert mit einem Skript (W3; seit [Phase 4](4-page-editor.md) `@jg/blocks/carousel`)
  - Das HTML aus Markdown bekommt sein Aussehen aus `@jg/blocks/blocks.css` (`.jg-prose`). Die Button-Klassen liegen jetzt in `@jg/blocks/button`; `apps/web/src/lib/button.ts` reicht sie durch
  - `/dev/blocks` gibt es nur in `astro dev`, mit `?lang=en` auf Englisch; das Beispielbild ist das Avatar der Website

### API (`apps/api`, `A`)

**A1 – API-Keys und öffentlicher Zugriff**
- Modul `api-keys` aus holzhacker, Zugriff `consumer`, Rate-Limit pro Key, `api-keys:create`, `E2E_API_KEY`
- Status und Dev-Routen unter `/public/v1` verlangen den Key; die Website sendet ihn (zusammen mit W1 committet, damit `develop` grün bleibt)
- Tests: Access-Matrix mit `consumer`, `lastUsedAt` gedrosselt, Key nie im Log
- Umgesetzt:
  - Mit A1 kam nur der Teil von W1, ohne den `develop` rot wäre: `API_KEY` in Umgebung, Startprüfung und Build-Prüfung der Website, der Client sendet ihn als `x-api-key`. Cache und Purge bleiben in W1
  - Keys sind `jg_` und 43 Zeichen base64url; gespeichert werden Name (eindeutig ohne Groß/Klein), SHA-256-Hash, die ersten 11 Zeichen und `lastUsedAt`. Die Routen unter `/internal/v1/api-keys` sind `user`; Anlegen und Widerrufen stehen im Audit-Log (`api_key.created`, `api_key.revoked`) und haben Texte im Dashboard
  - `consumer`-Routen deklarieren `api_key_invalid` und `rate_limited`; der Contract-Test verlangt beides. Eine Session ersetzt keinen Key. Das Public-Dokument nennt `x-api-key` als Security-Schema
  - `E2E_API_KEY` ist nur erlaubt, wenn die Dev-Routen an sind, und wird bei jedem Start unter dem Namen `e2e` gesetzt (ersetzt, nicht dupliziert). Playwright gibt denselben Key der Website als `API_KEY`
  - `clientOf(request)` für das Audit-Log liegt jetzt in `modules/audit/client.ts`

**A2 – Collections und Eigenschaften**
- Modul `collections` mit Routen für anlegen, ändern, löschen, Eigenschaften und Listen-Einstellungen; Singleton legt seine Page an; Slugs gegen Collections, Modul-Tabs und reservierte Pfade; alte Slugs
- Tests: Typ unveränderlich, `collection_not_empty`, gelöschte Option leert Werte im Entwurf, `slug_taken` pro Sprache, Kartenbild nur aus einer `image`-Eigenschaft; neuer Slug einer erreichbaren Collection schreibt die Historie, einer nie erreichbaren nicht
- Umgesetzt:
  - Routen unter `/internal/v1/collections`: Liste, anlegen, lesen, `PATCH` für Label, Slug, Sichtbarkeit und Beschreibung, `PUT …/properties`, `PUT …/list-settings`, löschen und `DELETE …/previous-slugs/{entryId}`. Schlüssel und Typ stehen nicht im `PATCH`; wer sie schickt, bekommt `validation_failed`
  - Der Schlüssel entsteht ohne Angabe aus dem deutschen Label (`slugify`); ergibt das keinen gültigen (z. B. „2026“), verlangt das API ihn (`validation_failed`, `key_invalid`). Eindeutigkeit von Schlüssel und Slugs pro Sprache sichern eindeutige Indexe, damit auch zwei gleichzeitige Anlagen nicht beide durchkommen; die Fehler nennen das Feld (`slug.en`)
  - Einstellungen brauchen beide Sprachen: Labels und Slugs über das Schema, Beschreibung und Eigenschaften über `missingFields`, als `collection_incomplete` mit den Pfaden (`properties.0.name.en`, Code `translation_missing`)
  - Eigenschaften werden als ganze Liste gesetzt, ihre Reihenfolge ist die der Formulare und Karten. `pruneValues` passt die Entwürfe aller Unterseiten in derselben Transaktion an, `pruneListSettings` die Liste
  - „Erreichbar“ heißt: eingeblendet, ein Singleton zusätzlich mit veröffentlichter Page. Nur dann hinterlässt ein neuer Slug einen Eintrag in `slug-history` (pro geänderter Sprache); nimmt eine Collection einen alten Slug, verschwindet sein Eintrag
  - Die Pages liegen schon in `pages` (Typ `PageDocument`): A2 legt die Page eines Singletons an, zählt Unterseiten und passt Entwürfe an; Entwurf, Veröffentlichen und Versionen kommen mit A4
  - Das API importiert `@jg/content` und `@jg/blocks` als TypeScript-Quelltext. Node löst die Pakete auf ihren Pfad außerhalb von `node_modules` auf und entfernt die Typen selbst, auch im gebauten Server; das Image in Phase 6 braucht deshalb die Quellen der Pakete
  - Audit: `collection.created`, `collection.updated`, `collection.deleted`; das Dashboard hat Texte dafür und für die neuen Fehlercodes

**A3 – Navigation**
- Reihenfolge und Sichtbarkeit von Modul-Tabs und Collections; eine neue Collection hängt sich ausgeblendet ans Ende, eine gelöschte verschwindet; Home und Quiz sind nicht verschiebbar
- Tests: neue Modul-Tabs aus dem Register erscheinen, ohne dass Daten migriert werden
- Umgesetzt:
  - Gespeichert wird ein Dokument `navigation` mit der Reihenfolge und der Sichtbarkeit der Modul-Tabs; die Sichtbarkeit einer Collection steht an der Collection. Beim Lesen fällt weg, was es nicht mehr gibt, und Neues hängt sich an: zuerst Modul-Tabs aus dem Register (sichtbar), dann Collections nach ihrem Alter (ausgeblendet, wie sie anfangen). Eine Migration ist dafür nie nötig
  - `PUT /internal/v1/navigation` setzt Reihenfolge und Sichtbarkeit aller Einträge auf einmal, in einer Transaktion mit den Collections. Fehlt ein Eintrag oder steht einer doppelt, ist die Liste veraltet (`navigation_outdated`, 409); ein unbekannter oder nicht sortierbarer Eintrag (Home, Quiz) ergibt `navigation_entry_unknown` mit seiner Stelle
  - `GET /public/v1/navigation` kam schon mit A3 statt mit A5, weil W2 es braucht: die sichtbaren Einträge mit Label und Pfad in beiden Sprachen. Home und Rechtstexte gehören der Website
  - Das Register der Modul-Tabs in `packages/content` hat jetzt auch die Namen pro Sprache; `pathOf(language, …segments)` baut jeden Pfad der Website
  - Audit: `navigation.updated`

**A4 – Pages, Versionen, Vorlagen**
- Modul `pages`: Entwurf mit `revision`, Veröffentlichen, Verwerfen, Zurücknehmen, Löschen, Versionen lesen und als Entwurf wiederherstellen, höchstens 20; Vorlagen und „Unterseite aus Vorlage“
- `uploads.sync` für Titelbild, OG-Bild, `image`-Eigenschaften, Bild- und Galerie-Blocks und Markdown, für Entwurf, veröffentlichten Stand und jede Version
- Slug-Historie beim Veröffentlichen; alte Slugs auflisten und entfernen
- Tests: `page_conflict`, `page_incomplete` mit Pfaden, ein Bild nur in einer alten Version bleibt `attached`, bis die Version wegfällt; Wiederherstellen holt ein `released` Bild zurück; Löschen gibt alles frei; Zurücknehmen lässt Entwurf, Versionen und deren Bilder stehen; ein Slug nur im Entwurf schreibt keine Historie, ein Slug, den eine andere Seite nimmt, verschwindet aus ihr
- Umgesetzt:
  - Routen unter `/internal/v1`: Unterseiten einer Collection (`GET`, anlegen, `PUT …/pages/order`), eine Page (`GET`, `PUT …/draft`, `publish`, `discard`, `unpublish`, `DELETE`), Versionen (Liste, ansehen, `restore`), alte Adressen einer Page und Vorlagen (`/collections/{id}/templates`, `/templates/{id}`)
  - Eine neue Unterseite bekommt ihren Slug aus dem Titel; ist er in der Collection vergeben (Entwurf oder veröffentlicht), `-2`, `-3`; ohne Buchstaben `seite`. Aus einer Vorlage kommen die Blocks mit neuen Ids, auch in Spalten
  - Der Entwurf wird als Ganzes mit `revision` gespeichert; ist sie veraltet, `page_conflict`. Er muss zur Art passen (Meta von Singleton oder Unterseite, Werte nur bekannter Eigenschaften, Eigenschaft-Blocks nur in Multitons) und Slugs frei haben, die keine andere Unterseite im Entwurf oder veröffentlicht hat
  - Jede Antwort mit einer Page nennt `state` (`draft`, `published`, `changed`) und `missing`: dieselbe Liste, mit der `publish` sonst `page_incomplete` meldet (Pfad, Sprache, Grund). So sieht das Dashboard fehlende Felder, bevor es veröffentlicht
  - Veröffentlichen ohne Änderung legt keine Version an und meldet `page_unchanged`. Sonst kopiert es den Entwurf, setzt beim ersten Mal `firstPublishedAt` (der Tag ohne `publishedAt`), legt eine Version an und löscht die 21., alles in einer Transaktion mit `uploads.sync` für Entwurf, veröffentlichten Stand und Version
  - Wiederherstellen macht eine Version zum Entwurf, ohne Werte von Eigenschaften, die es nicht mehr gibt; seine Bilder werden wieder gehalten
  - Pages und Collections teilen `pages/cleanup.ts`: Eine gelöschte Page gibt die Bilder von Entwurf, veröffentlichtem Stand und allen Versionen frei; eine gelöschte Collection nimmt ihre Pages und Vorlagen mit
  - Audit: `page.published`, `page.unpublished`, `page.deleted`, `page.restored`. Verwerfen, Speichern und Vorlagen stehen nicht im Audit-Log

**A5 – Aufgelöste Page und Draft-Modus**
- `resolve`, `sitemap` (`navigation` kam mit A3); Sortierung und Filter der Übersicht; Preview-Token
- Tests: jede Art von Pfad in beiden Sprachen; alter Slug ergibt `redirect` direkt auf den heutigen Pfad, auch über zwei Umbenennungen und für Unterseiten einer umbenannten Collection; ausgeblendete Collection ist `not_found` außer mit Token; zurückgenommene Unterseite fehlt in Übersicht und Sitemap, ihr alter Slug ergibt `not_found`
- Umgesetzt:
  - `GET /public/v1/resolve?path=…&filter=…` antwortet immer 200 mit `kind`. `singleton`, `overview`, `subpage` und `not_found` bringen Sprache, Navigation und `preview` mit, die ersten drei auch `alternates`; `redirect` nur `location`. Pfade von Home, Modul-Tabs und Rechtstexten sind `not_found`, weil die Website sie selbst routet
  - Die Page kommt in einer Sprache: Blocks über `resolveBlocks` aus `@jg/blocks`, Bilder ohne Upload-Id, die Karten-Eigenschaften mit Namen, `date` (Tag der Veröffentlichung) und `modifiedAt` für JSON-LD, `seo` mit den Rückfällen SEO-Titel → Titel, SEO-Beschreibung → Teaser, OG-Bild → Titelbild
  - Karten zeigen das Kartenbild, sonst das Titelbild. Das Logo im Kopf einer Unterseite ist nur der Wert der Kartenbild-Eigenschaft, ohne Rückfall aufs Titelbild, das die Unterseite ohnehin zeigt
  - Sortierung: fehlende Werte stehen in beiden Richtungen am Ende, Gleichstand sortiert nach Datum (neueste zuerst), dann von Hand. Der Wert einer inzwischen gelöschten Option, den ein veröffentlichter Stand noch trägt, zählt als kein Wert
  - Filter: `filter` ist die Id einer Option. Die Antwort nennt nur Optionen mit Unterseiten und `active`, auch für eine Option ohne Unterseiten (dann ist die Liste leer); ohne Filter-Eigenschaft wird der Parameter ignoriert. Die Reihe bei höchstens einer Option weglassen ist Sache der Website
  - `GET /public/v1/sitemap` listet nur, was zu Collections gehört: Übersichten, Singletons und Unterseiten mit `lastModifiedAt`. Home und Modul-Tabs ergänzt die Website (W4)
  - Draft-Modus: `POST /internal/v1/preview-tokens` nimmt einen Pfad und liefert den Link `/preview?token=…&path=…` der Website. Das Token sind 32 Zufallsbytes; Redis hält nur den Hash mit dem Ablauf, eine Stunde lang. `resolve` mit `x-preview-token` zeigt die Entwürfe aller Pages, ausgeblendete Collections und nie veröffentlichte Unterseiten (ohne Datum: heute); eine Unterseite ohne Slug in der Sprache fehlt. Die Navigation bleibt die veröffentlichte. Ein abgelaufenes Token ergibt 401 `preview_token_invalid`, `preview.expiresAt` füllt den Hinweis-Streifen
  - Nachgezogen aus A2: Bilder in der Beschreibung einer Collection werden mit `collection:<id>` gehalten und beim Löschen freigegeben; vorher hätte die Bereinigung sie nach einem Tag gelöscht
  - Öffentliche Schemas heißen `Public…`, wie der Contract-Test verlangt

**A6 – OG-Variante und Purge**
- Variante `og` im Worker, Bucket-Policy für `.jpg` in `infrastructure/s3-init.sh`, `uploads:reprocess` erzeugt sie für alte Uploads
- Queue `website` mit Debounce und HMAC
- Tests: `og` ist 1200 × 630 und ohne Metadaten; das Original bleibt privat; Purge nach Veröffentlichen genau einmal bei drei schnellen Änderungen
- Umgesetzt:
  - Die Regeln eines Zwecks sagen, ob er ein Vorschaubild bekommt (`og: true` für `image`). Es ist immer 1200 × 630, auch aus kleineren Bildern, aufrecht, ohne Metadaten und auf Weiß, wo das Bild transparent ist. Es liegt als `og-<token>.jpg` neben den Varianten, hat deren Token und verschwindet mit ihnen
  - `Image` und `PublicImage` haben `og` (URL oder `null`): `null` heißt, das Upload ist älter und braucht `uploads:reprocess`. `resolve` liefert es über `seo.image.og`
  - `infrastructure/s3-init.sh` gibt auch `*.jpg` frei; lokal einmal `docker compose -f docker-compose.dev.yml up s3-init` laufen lassen. Produktion bekommt die Policy in Phase 6 von Hand
  - Routen, die die Website ändern, tragen `config.purgesWebsite`; nach einer erfolgreichen Antwort, aber bevor sie rausgeht, stellt ein Hook den Purge in die Queue `website`. Das sind Veröffentlichen, Zurücknehmen, Löschen, Sortieren und alte Adressen entfernen bei Pages; Ändern, Eigenschaften, Liste, Löschen und alte Adressen bei Collections; die Navigation. Eine neue Collection ist ausgeblendet und löst keinen aus; Veröffentlichen ohne Änderung löst einen aus, der dank Debounce nichts kostet
  - Debounce über BullMQ (`deduplication` mit `extend` und `replace`): jede Änderung schiebt den Job um 2 Sekunden. Lässt er sich nicht einstellen (Redis weg), wird das geloggt und die Änderung gilt trotzdem; die Website zeigt sie dann nach ihren 60 Sekunden Cache
  - Der Worker ruft `POST {WEBSITE_URL}/purge` mit `x-purge-timestamp` (Millisekunden) und `x-purge-signature` (HMAC-SHA256 des Zeitstempels in Hex). Die Website nimmt nur Aufrufe an, die höchstens 5 Minuten alt sind. Ein 4xx außer 429 ist endgültig, sonst sechs Versuche in etwa zweieinhalb Minuten
  - Wie bei A1 kam der Teil von W1 mit, ohne den die Jobs scheitern würden: `WEBSITE_PURGE_SECRET` in Umgebung und Prüfung der Website und die Route `POST /purge`, die die Signatur prüft. Den Cache, den sie leert, bringt W1. API und Worker verlangen die Variable ebenfalls (mindestens 32 Zeichen)

**A7 – Flow-Test und Export**
- Flow-Test: Multiton anlegen, Eigenschaft, Unterseite mit Bild, unvollständig abgelehnt, veröffentlichen, `resolve` zeigt sie, Slug ändern, alter Pfad leitet um, zurücknehmen, löschen, 7 Tage später ist das Bild weg
- `openapi:export` und beide Clients aktuell
- Umgesetzt:
  - `test/collections-flow.test.ts` läuft mit API und Worker wie in Produktion: Der Worker rendert das Bild wirklich, und eine nachgestellte Website nimmt die Purges entgegen. Über den Plan hinaus prüft er die Navigation, das Vorschaubild, die Sitemap, die Versionen, dass ein zurückgenommener Stand sein Bild weiter hält und dass jeder Purge signiert ist
  - Dokumente und Clients waren nach A6 schon aktuell; `pnpm api:generate` ändert nichts. Das sichern der Contract-Test (die Dokumente) und in CI der Schritt „Generated API clients are up to date“ (die Clients)

### Website (`apps/web`, `W`)

**W1 – Cache und Purge**
- `API_KEY` in der Umgebung und ihrer Prüfung (kam mit A1); Cache mit 60 s und Rückfall auf alte Antworten; `POST /purge` mit HMAC
- Tests: Cache, Rückfall, falsches HMAC wird abgelehnt
- Umgesetzt:
  - `src/lib/api/cache.ts`: Antworten bleiben 60 Sekunden frisch. Ist das API nicht erreichbar (keine Antwort, 5xx oder 429), springt eine bis zu 24 Stunden alte Antwort ein und das Log meldet `api_stale_answer`; eine Ablehnung (4xx) wird nie durch eine alte Antwort verdeckt. Wer gleichzeitig fragt, wartet auf dieselbe Anfrage. Höchstens 1000 Antworten, die älteste geht zuerst, damit unbekannte Pfade den Speicher nicht füllen
  - `POST /purge` macht jede Antwort alt, behält sie aber als Ersatz: Fällt das API direkt nach einer Änderung aus, zeigt die Website den letzten Stand statt einer Fehlerseite. Eine Anfrage, die vor dem Purge begann, zählt nicht als frisch, und wer danach fragt, wartet nicht auf sie
  - Die Navigation geht durch den Cache; `resolve` und `sitemap` folgen mit W3 und W4, Entwürfe (W5) nie
  - E2E: Der Navigationstest lädt neu, bis der Purge des Workers angekommen ist, und prüft so den ganzen Weg API → Queue → Worker → Website. Ein Purge ohne oder mit falscher Signatur bekommt 401
  - Das README nennt beim ersten Start jetzt auch `WEBSITE_PURGE_SECRET` und den API-Key der Website

**W2 – Navigation und Footer**
- Aus dem API statt aus `PATHS`; Sprachumschalter über die Alternativen
- E2E: ausgeblendeter Eintrag erscheint nicht; Reihenfolge aus dem Dashboard
- Umgesetzt:
  - Die Navigation holt `GET /public/v1/navigation` bei jeder Seite (bis W1 den Cache bringt). Ist das API nicht erreichbar, bleibt nur Home, und die Seite wird trotzdem gezeigt
  - `PATHS` ist weg: Seiten geben ihre Pfade in beiden Sprachen als `alternates` an das Layout, Modul-Tabs über `moduleAlternates(key)` aus dem Register in `packages/content`. Ohne `alternates` (404) gibt es weder Canonical noch Gegenstück, und der Sprachumschalter führt nach Home
  - Ein Eintrag ist aktuell auf seiner Seite und auf allen darunter (`isCurrent`), Home nur auf seiner eigenen
  - Labels der Modul-Tabs und der Rechtstexte kommen aus dem Register; die eigenen Texte der Website behalten nur „Hauptnavigation“ und „Home“
  - E2E `tests/user/navigation.spec.ts`: Reihenfolge und Sichtbarkeit über das API setzen, auf der Website in beiden Sprachen prüfen, in vier Geräten und beiden Themes, danach den alten Stand zurück. Der Sprachtest in `website.spec.ts` prüft jetzt einen Modul-Tab statt des fest eingebauten Links „Projects“

**W3 – Routen und Blocks**
- Catch-all für Singleton, Übersicht (Kacheln, Streifen, Filter) und Unterseite; Galerie-Lightbox und Blättern der Streifen als kleine Skripte
- E2E: jede Art von Seite in vier Geräten ohne Überlauf; das erste Bild lädt sofort; Filter ohne JavaScript
- Umgesetzt:
  - `src/pages/[...path].astro` und `en/[...path].astro` fragen `resolve` über den Cache (Schlüssel mit Pfad und `?filter=`) und zeigen Singleton, Übersicht oder Unterseite. `redirect` antwortet 301 und behält die Query; `not_found` und eine Ablehnung des API sind 404; ist das API weg und keine Antwort im Cache, kommt die Fehlerseite mit 503, `Retry-After: 60` und `noindex`. Die Navigation kommt dabei aus der Antwort von `resolve`, ohne zweite Anfrage
  - Singleton: Titel als H1, darunter die Blocks; das erste Bild lädt sofort. Unterseite: Titelbild in der Spaltenbreite (16:9, lädt sofort, sonst der erste Bild-Block), Kopf mit Logo, Titel, Datum (`19.12.2026`, englisch `Dec 19, 2026`) und den Karten-Eigenschaften; eine URL-Eigenschaft verlinkt den ersten Status, ohne Status bleibt sie ein Link-Button
  - Übersicht: Beschreibung als Intro, Filter, darunter Kacheln bis lg und Streifen ab lg; ein unsichtbares H1 trägt den Titel. Der Filter erscheint ab zwei Optionen; „Alle“ ist ohne Filter aktiv. Der Seitentitel bekommt die aktive Option („Werke: live“). Ohne Unterseiten „Hier ist noch nichts.“, mit einem alten Filter-Link „Keine <Collection> mit diesem Filter.“ und „Alle zeigen“ (das Design sagt „mit diesem Status“, was für andere Namen der Eigenschaft nicht passt)
  - Karten zeigen Status und Text, aber keine URL-Eigenschaft: Ein Link in der Kachel, die selbst ein Link ist, ist kein gültiges HTML. Kacheln und Logos zeigen beim Laden keine Farbe, weil sie bei `contain` neben dem Bild stünde
  - Streifen: 5 pro Seite, ab 2xl 10; leere Streifen füllen die letzte Seite. Die Box ist so breit wie eine Seite eingeklappter Streifen und wächst mit dem aufgeklappten mit, damit die Reihe zentriert bleibt. `src/scripts/strips.ts` zeigt die Chevrons, blättert um eine Seite und sagt „Seite 2 von 2“; ohne JavaScript scrollt die Box
  - Dafür liefert `PublicCard` jetzt auch `cover` und `logo` einzeln (die Streifen zeigen beide); `image` bleibt das Bild der Kachel
  - Galerie: `src/scripts/gallery.ts` öffnet die Lightbox (`<dialog>`, nur auf Seiten mit Galerie) mit Zähler, Bildunterschrift, Pfeiltasten, Wischen (seit [Phase 5](5-modules.md) mit Umlauf); Escape, „Schließen“ oder ein Klick neben das Bild schließt, der Fokus geht zurück aufs Bild. Karussells blättern
  - Titel aus dem Inhalt behalten im Kopf der Unterseite und beim Singleton ihre Schreibweise; Kacheln und Streifen sind wie im Design klein
  - `SIGNAL_DOT` kommt aus `@jg/blocks/render`, damit Filter und Status dieselben Farben haben
  - Behoben aus W2: Das versteckte Label „Home“ (`sr-only`, also absolut positioniert) bezog sich auf den Viewport und verbreiterte auf dem Telefon die Seite, sobald die Navigation scrollte; der Header ist jetzt `relative`
  - E2E `tests/user/website-pages.spec.ts`: Multiton mit sechs Unterseiten, Filter, Logo und URL; Singleton. Übersicht mit Streifen und Blättern, Filter ohne JavaScript (auch ein alter Link), Unterseite mit Kopf, Blocks und Lightbox, Sprachwechsel, 404; Übersicht, Unterseite und Singleton auf allen Geräten ohne Überlauf. `uploadPhoto` in `src/dev-image.ts` lädt das Foto wie das Dashboard hoch

**W4 – SEO**
- Meta, OG, JSON-LD, `sitemap.xml`, `robots.txt`, `hreflang`, Canonical, 301 für alte Slugs, 404 und 503
- Tests: JSON-LD ist gültiges JSON und entspricht der Page; die Sitemap enthält genau die veröffentlichten Pfade beider Sprachen
- Umgesetzt:
  - `Layout.astro` nimmt Beschreibung, Vorschaubild, Typ und JSON-LD; `src/lib/seo.ts` baut daraus Meta-, Open-Graph- und Twitter-Tags (`og:locale` mit Alternative, Bild 1200 × 630 als `summary_large_image`, ohne Bild `summary`). Vorschau-Tags gibt es nur für Seiten mit Canonical; 404 und 503 tragen `noindex`
  - Unterseite und Singleton: SEO-Titel, SEO-Beschreibung und die `og`-Variante aus `seo` von `resolve`. Übersicht: die Beschreibung der Collection als Text (ohne Tags und Fußnoten, an einem Wort vor 160 Zeichen gekürzt), kein Bild; mit Filter bleibt die Übersicht Canonical. Home: ein eigener Satz pro Sprache
  - JSON-LD: `Person` (mit `@id`, Avatar und Beruf) und `WebSite` auf Home; `CreativeWork` mit Autor, `datePublished` und `dateModified` und `BreadcrumbList` (Home, Collection, Unterseite) auf Unterseiten. Im `<script>` sind `<`, `>` und `&` maskiert, damit kein Inhalt das Skript beenden kann
  - `/sitemap.xml`: Home und die Einträge von `GET /public/v1/sitemap` über den Cache, jede Seite einmal pro Sprache mit beiden Sprachen und `x-default` als `xhtml:link`. Modul-Tabs kommen mit ihren Modulen dazu, solange sie 404 antworten, fehlen sie. Ohne API und Cache 503. `/robots.txt` sperrt `/preview` und `/dev/` und nennt die Sitemap
  - Bewusst nicht: ein Vorschaubild für Home und Übersichten (es gibt keins in 1200 × 630), JSON-LD für Singletons, `sameAs` vor dem Kontakt-Modul (Phase 5). `og:title` ist der Seitentitel ohne „· janne göbel“, der steht in `og:site_name`
  - 301 für alte Slugs, 404 und 503 kamen mit W3; der E2E prüft sie hier mit
  - Behoben aus A5: Der Tag einer Unterseite (Datum im Kopf, Sortierung, `datePublished`) und das Datum der Liste im Dashboard sind jetzt der Tag in Berlin (`dayOf`, seit Phase 4 in `@jg/content`). Vorher war es der Tag in UTC: Was um 00:30 Uhr veröffentlicht wurde, trug den Vortag
  - E2E in `tests/user/website-pages.spec.ts`: Canonical, `hreflang`, Beschreibung, OG und Twitter einer Unterseite, JSON-LD als JSON gelesen und mit der Page verglichen, Canonical einer gefilterten Übersicht, `Person` auf Home, 301 nach einem neuen Slug (mit Query), 404 mit `noindex`, die Sitemap mit genau den veröffentlichten Pfaden beider Collections in beiden Sprachen, `robots.txt`

**W5 – Draft-Modus**
- `/preview`, Cookie, Hinweis-Streifen, „Beenden“, Header gegen Index und Cache
- E2E: Entwurf sichtbar nur mit Cookie; nach Ablauf zeigt die Seite wieder den veröffentlichten Stand
- Umgesetzt:
  - `/preview?token=…&path=…` (der Link aus „Im Web ansehen“) legt das Token in das Cookie `jg_preview` (`HttpOnly`, `SameSite=Lax`, eine Stunde, `Secure` unter https) und leitet mit 303 ohne Token auf den Pfad weiter, damit es in keiner Adresszeile und keinem Verlauf steht. Nur Pfade dieser Website sind Ziel (`//host`, Backslash und Fremdes führen auf Home). Ob das Token gilt, sagt erst `resolve`
  - Mit dem Cookie fragen die Seiten der Collections `resolve` mit `x-preview-token` und nie über den Cache; sie antworten mit `X-Robots-Tag: noindex`, `Cache-Control: private, no-store` und `<meta name="robots" content="noindex">`. Ein abgelaufenes oder unbekanntes Token (`preview_token_invalid`) zeigt den veröffentlichten Stand und löscht das Cookie
  - Hinweis-Streifen wie `DraftBanner` über der Navigation: „**Entwurf** · sichtbar bis 14:32“ (Ablauf in Berlin) und „Beenden“; die Shell bekommt dafür eine Zeile mehr. „Beenden“ ist `/preview/end?path=…`: Das Cookie geht, dieselbe Seite zeigt den veröffentlichten Stand oder die 404. Auch eine 404 im Draft-Modus trägt den Streifen
  - Fällt das API im Draft-Modus aus, kommt die 503 ohne Rückfall: Entwürfe liegen nie im Cache. Ein falsches Token führt still auf den veröffentlichten Stand; die Uhrzeit steht wie das Datum englisch im US-Format
  - Home und die übrigen eigenen Seiten der Website kennen keine Entwürfe und zeigen den Streifen nicht; `robots.txt` sperrt `/preview` ohnehin
  - E2E `tests/user/draft-mode.spec.ts`: Link aus dem API, Adresse ohne Token, Streifen, Entwurf statt veröffentlichtem Text, Cookie-Attribute, Header, eine nie veröffentlichte Unterseite in Übersicht und eigener Seite, ein zweiter Browser sieht nur Veröffentlichtes (der Cache hält keinen Entwurf), ein unbekanntes Token zeigt Veröffentlichtes und verschwindet, `/preview` leitet nicht nach außen, „Beenden“; Streifen auf allen Geräten

### Dashboard (`apps/dashboard`, `D`)

**D1 – API-Keys**
- Seite unter Einstellungen wie im Design; Key einmal mit Kopieren
- E2E: anlegen, Key funktioniert gegen `/public/v1/status`, widerrufen, Key wird abgelehnt
- Umgesetzt:
  - Seite `/api-keys` wie `PageApiKeys`: Card „Zugriff auf das Public-API“ mit einer Zeile pro Key (Name, Anfang, angelegt, zuletzt benutzt, „Widerrufen“), ohne Keys ein Hinweis mit derselben Hauptaktion. „Zuletzt benutzt“ steht wie bei den Sitzungen als „Heute, 14:32“ statt „vor 3 Minuten“; der Wert ist ohnehin nur auf 5 Minuten genau
  - Anlegen fragt nach dem Namen; `api_key_name_taken` steht am Feld. Danach zeigt ein eigener Dialog den Key einmal mit „Kopieren“ (2 s ein Häkchen); er schließt nur über „Fertig“ oder Escape, nicht über einen Klick daneben. Widerrufen fragt mit Name und Folge nach
  - Sidebar: „API-Keys“ ersetzt „Medien“ unter Einstellungen. Unter 1150 px führt „Einstellungen“ in der unteren Leiste vorerst direkt auf die API-Keys; mit der Navigation (D2) bekommt der Bereich eine eigene Seite
  - E2E `tests/api-keys.spec.ts` auf allen vier Geräten: erreichbar über Sidebar bzw. untere Leiste; Pflichtfeld, Key einmal sichtbar, Kopieren in die Zwischenablage, Klick daneben schließt nicht, Key gilt gegen `/public/v1/status` und füllt „zuletzt benutzt“, derselbe Name in anderer Schreibung wird am Feld abgelehnt, widerrufen ergibt 401. Die Seite steht in `visual.spec.ts`, die Dialoge als Screenshots im Test

**D2 – Collections und Navigation**
- Sidebar, anlegen, Einstellungen mit Eigenschaften und Liste, löschen; Navigation mit dnd-kit
- E2E: Multiton und Singleton anlegen, Eigenschaft `select` mit Optionen, Reihenfolge ändern per Tastatur
- Umgesetzt:
  - Sidebar: „Inhalte“ mit jeder Collection in der Reihenfolge der Navigation (Multitons mit Anzahl der Unterseiten) und (+); „Navigation“ unter Einstellungen. Unter 1150 px öffnen „Inhalte“ und „Einstellungen“ der unteren Leiste je eine Liste (`/contents`, `/settings`); der Eintrag bleibt auf den Seiten darunter markiert. Ohne Collections zeigen Inhalte und Übersicht den leeren Zustand
  - Bis D3 die Seite der Collection und die Page bringt, führen Sidebar, Inhalte und „Anlegen“ auf die Einstellungen (`/collections/<id>/settings`, Tab in der Adresse)
  - „Collection anlegen“: Typ als zwei Karten, Label und Slug in beiden Sprachen; der Slug folgt dem Label, bis man ihn selbst ändert, der Schlüssel steht in der Beschreibung. Probleme des Schlüssels (`key_invalid`, `collection_key_taken`) stehen am deutschen Label. Danach ein Toast mit „Einblenden“. Der Dialog wird erst beim ersten Öffnen geladen
  - `LocalizedField`: eine Sprache für alle Felder der Seite; fehlt eine Fassung, trägt ihr Tab den Punkt und unter dem Feld steht „Englische Fassung fehlt“, auch wenn gerade Deutsch zu sehen ist
  - Allgemein: Label, Slug (darunter beide Adressen), Beschreibung (Markdown, ohne Bilder bis D3), Schlüssel und Typ fest, alte Adressen, Sichtbarkeit, Löschen. „Entfernen“ einer alten Adresse fragt nicht; der Toast bietet „Rückgängig“, und gelöscht wird erst, wenn er verschwindet, weil das API eine Adresse nicht zurückholen kann
  - Eigenschaften: sortierbare Liste (Verschieben speichert sofort) mit Typ und Verwendung („auf Karten“, „Filter“, „Kartenbild“, „Sortierung“), darunter der Editor; „Eigenschaft“ fragt zuerst nach dem Typ. Ids entstehen beim ersten Speichern aus dem deutschen Namen bzw. Label (`status`, `live`), weil Options-Ids in `?filter=` der Website stehen. Ohne „Labels übersetzbar“ gilt ein Label für beide Sprachen. Wer mit ungespeicherten Änderungen zu einer anderen Eigenschaft wechselt oder eine neue anlegt, wird gefragt, ob sie verworfen werden
  - Liste: Sortierung, Richtung (nicht bei manuell), Kartenbild und Filter nur mit passenden Eigenschaften, „Keins“ beim Kartenbild nur ohne Bild-Eigenschaft, höchstens drei auf Karten
  - Navigation: eine Liste mit dnd-kit (Maus, Finger, Tastatur mit Ansagen auf Deutsch und Englisch), Switch pro Eintrag, Home gesperrt; jede Änderung speichert sofort
  - Die Signalfarben kommen aus `@jg/tokens/signals.css`, das der Build der Tokens jetzt aus derselben JSON wie die Website erzeugt
  - `@jg/content/plain`: Sprachen, Konstanten der Eigenschaften und Listen, `slugify` und das Register ohne zod. Das Paket ist `sideEffects: false`; ohne beides landeten zod und die Markdown-Pipeline im Bundle des Dashboards (+215 kB)
  - Switch, Textarea und Radio-Group kamen über die shadcn-CLI (`base-lyra`)
  - Selects sind auf dem Telefon jetzt so hoch wie Eingabefelder (`SELECT_CONTROL`; die eigene Höhe des Triggers von shadcn gewann vorher, auch bei Sprache im Profil und den Filtern des Audit-Logs). Label-Zeilen haben die Höhe der Sprach-Tabs (`FIELD_HEAD`), damit Felder nebeneinander auf einer Linie stehen
  - E2E `tests/user/collections.spec.ts` (im User-Projekt, weil Collections die Navigation der Website ändern; am Ende gelöscht): Multiton und Singleton über die Oberfläche, fehlende englische Fassung, Auswahl mit zwei Optionen und Farbe, Filter, Verschieben per Tastatur (wartet auf die Ansagen), Sichtbarkeit, Löschen beider. Seiten in `visual.spec.ts` und als Screenshots in allen Geräten

**D3 – Pages**
- Liste der Unterseiten, anlegen (leer oder aus einer Vorlage, falls es eine gibt), Einstellungen, Block-Formulare, Markdown-Feld, Speichern mit Konflikt, Veröffentlichen, Verwerfen, Zurücknehmen, Löschen, „Im Web ansehen“
- E2E: fehlende Übersetzung blockiert und markiert das Feld; Konflikt aus zwei Tabs
- In drei Slices geteilt, weil D3 etwa dreimal so groß ist wie D2:
  - **D3a:** Seite der Collection mit der Liste der Unterseiten, anlegen (mit Vorlage), Menü einer Zeile
  - **D3b:** Page-Editor mit Leiste, Speichern mit Konflikt, lokaler Sicherung, Veröffentlichen, Verwerfen, Zurücknehmen, Löschen und dem Tab Einstellungen (Metadaten, Eigenschaften, SEO); ein Singleton öffnet seine Page
  - **D3c:** die neun Block-Formulare mit Hoch, Runter, Duplizieren, Löschen und „Block“ (+), das Markdown-Feld mit Bild-Upload (auch für die Beschreibung der Collection), E2E für fehlende Übersetzungen in Blocks
- Umgesetzt in D3a:
  - `/collections/<id>`: Titel mit Typ und „ausgeblendet“, „Einstellungen“ und „Unterseite anlegen“; Tabelle mit Titel, Slug, Status (die Filter-Eigenschaft, sonst die erste Auswahl; ohne Auswahl keine Spalte), Zustand, Datum und Menü. Ohne Unterseiten der leere Zustand. Sidebar, Inhalte und „Collection anlegen“ führen jetzt hierher; ein Singleton leitet bis D3b auf seine Einstellungen weiter, die Einstellungen eines Multitons haben „Zurück“
  - Bei Sortierung „Manuell“ tragen die Zeilen einen Griff (dnd-kit wie die Navigation), jede Verschiebung speichert sofort. Sonst stehen sie in der gespeicherten Reihenfolge, nicht in der der Website
  - „Unterseite anlegen“: Titel in beiden Sprachen, die Vorlage nur, wenn die Collection welche hat. Bis D3b bleibt man danach auf der Liste
  - Menü einer Zeile: „Im Web ansehen“ (veröffentlicht und unverändert in einer sichtbaren Collection direkt, sonst über einen Preview-Link, den die Website mit W5 annimmt), „Veröffentlichung zurücknehmen“ (nicht bei Entwürfen) und „Löschen“ mit der Anzahl der Versionen. „Öffnen“ kommt mit dem Editor in D3b
  - Die Tabelle scrollt auf dem Telefon in ihrer Box; die Box ist `relative`, sonst schoben die versteckten Spaltennamen (`sr-only`) die ganze Seite breiter
  - `SortableList` ist aufgeteilt in `SortableArea` (Sensoren, Ansagen) und `useSortableItem` (Griff pro Zeile), damit auch Tabellenzeilen sortierbar sind; `Page` hat `back` und `badge`; passen die Badges nicht mehr neben den Titel, rücken sie gemeinsam in eine zweite Zeile
  - E2E im Collections-Ablauf: Unterseite anlegen (fehlende englische Fassung), in der Tabelle als Entwurf mit Slug, Spalte Status, Löschen über das Menü mit „0 Versionen“; das Aufräumen löscht übrig gebliebene Unterseiten zuerst

- Umgesetzt in D3b:
  - Route `/collections/<id>/pages/<pageId>` (Tab in der Adresse, `?tab=settings`), damit die Sidebar die Collection markiert. Ein Singleton leitet von `/collections/<id>` dorthin; seine Einstellungen stehen im Menü der Leiste und führen mit „Zurück“ wieder zur Page. Nach „Unterseite anlegen“ öffnet sich der Editor; Titel und „Öffnen“ in der Tabelle führen hinein
  - Leiste wie `PageSubpageContent`: Zurück (nur Unterseiten), Titel, Zustand (mit ungespeicherten Änderungen an einer veröffentlichten Page „Geändert“), Speicherstatus, „Im Web ansehen“, „Speichern“, Menü (Verwerfen, Zurücknehmen, Löschen; beim Singleton „Einstellungen der Collection“) und „Veröffentlichen“. Unter md „Speichern“ als Icon und „Im Web ansehen“ im Menü. „Veröffentlichen“ ist bei einer unveränderten veröffentlichten Page aus; Strg/⌘ + S speichert
  - Fehlende Felder prüft das Dashboard mit demselben `missingFields` und Schema wie das API; das Schema einer Page ist dafür als `pageContentSchema` nach `@jg/blocks/schema` gezogen. zod und die Markdown-Pipeline lädt nur der Editor (76 kB gzip), das Haupt-Bundle bleibt ohne. Fehlende Übersetzungen zeigen Alert, Tab-Punkt und Feld sofort, leere Pflichtfelder erst nach dem ersten Versuch zu veröffentlichen
  - Veröffentlichen speichert zuerst; fehlt etwas, zeigt „Noch nicht vollständig“ jedes Feld mit „Zum Feld“, das Tab und Sprache wechselt und das Feld fokussiert. Felder mit Problemen des API (`slug_taken`, zu lang, ungültige URL) tragen den Text, der Editor springt zum ersten
  - Speichern schickt den ganzen Entwurf mit `revision`; `page_conflict` zeigt „Woanders geändert“, sperrt Speichern und Veröffentlichen und lädt mit „Neu laden“ neu. Der Editor hält seine eigene Kopie der Page, damit ein Neuladen im Hintergrund die `revision` nicht still ersetzt
  - Der ungespeicherte Stand liegt nach jeder Änderung (300 ms) und beim Verlassen in `localStorage`; beim nächsten Öffnen „Ungespeicherte Änderungen von …“ mit „Wiederherstellen“ und „Verwerfen“, mit eigenem Text, wenn die Page inzwischen woanders gespeichert wurde. Beim Konflikt wird er sofort geschrieben, damit er das Neuladen übersteht. Werte inzwischen gelöschter Eigenschaften fallen beim Wiederherstellen weg
  - Verlassen mit ungespeicherten Änderungen fragt („Seite verlassen?“, auch beim Schließen des Tabs); der Stand bleibt im Browser. Ein Tab-Wechsel ist kein Verlassen
  - Tab Einstellungen wie `PageSubpageSettings`: Metadaten (Titel, Slug mit Adresse und dem Hinweis auf die Weiterleitung nach einer Änderung, alte Adressen, Teaser, Datum, Titelbild), Eigenschaften (Auswahl mit Signalfarbe, Text, Datum, URL, Zahl, Ja/Nein, Bild) und SEO mit Platzhaltern aus Titel und Teaser. Der Slug folgt dem Titel, solange die Page nie veröffentlicht war und man ihn nicht selbst geändert hat. Ja/Nein ist ein Segmented Control „Keine Angabe · Ja · Nein“ statt des Switches aus dem Design, weil „nein“ auf der Website erscheint, kein Wert aber nicht; Toggle-Group kam dafür über die shadcn-CLI
  - Bilder stehen im Entwurf als Upload-Id; `UploadImageField` holt das Bild dazu. `PreviousSlugs` dient Collection und Page
  - Tab Inhalt bis D3c: eine Card pro Block mit Typ, „Block n von m“ und Punkt, ohne Blocks der leere Zustand
  - E2E `tests/user/pages.spec.ts`: aus der Tabelle öffnen, Teaser nur deutsch, Eigenschaft, Speichern, „Noch nicht vollständig“ mit „Zum Feld“, Veröffentlichen, neuer Slug mit Hinweis, Verwerfen, Rückfrage beim Verlassen, Wiederherstellen aus dem Browser, Konflikt aus einem zweiten Tab mit Neuladen, Zurücknehmen, Löschen; Einstellungen und Inhalt auf allen Geräten. Der Collections-Ablauf prüft, dass ein Singleton seine Page öffnet
- Umgesetzt in D3c:
  - Tab Inhalt wie `PageSubpageContent`: eine Card pro Block mit Typ-Icon, Name, „Block n von m“, Punkt und Hoch, Runter, Duplizieren, Löschen (am Rand deaktiviert); darin das Formular. „Block“ (+) unter der Liste und im leeren Zustand öffnet die Typen als Menü, der neue Block hängt sich an und bekommt den Fokus. Löschen fragt nicht, der Toast bringt den Block zurück. Duplizieren gibt neue Ids, auch in Spalten
  - Formulare in `apps/dashboard/src/components/blocks/` wie `BlockForms`: Markdown, Überschrift (Ebene, Anker als Beschreibung), Bild (Breite, Alt-Text Pflicht), Galerie (mehrere Dateien auf einmal, Thumbnails per Maus sortierbar, „Nach vorn“/„Nach hinten“ für die Tastatur, das gewählte Bild zeigt Alt-Text und Bildunterschrift), Tabelle (Zellen in der gewählten Sprache, Pfeiltasten wandern, „Zeile“, „Spalte“, ein Kreuz nach jeder Zeile und unter jeder Spalte zum Entfernen, mit Rückgängig; leere Zeilen und Spalten bleiben im Entwurf und erscheinen nicht auf der Website), Link-Button, Eigenschaft (ohne Bild-Eigenschaften; das Menü bietet sie nur Unterseiten mit einer passenden Eigenschaft an), Spalten (2 oder 3; weniger Spalten schieben die Blocks der letzten in die vorletzte; ein Block einer Spalte öffnet sein Formular darunter) und Trenner (Größe nur für Abstand). Auswahlen mit wenigen Werten sind ein Segmented Control (`SegmentedControl`), wie die Sprach-Tabs
  - `MarkdownField` für Markdown-Blocks und die Beschreibung der Collection: Monospace mit Mindesthöhe, „Bild einfügen“ startet den Upload und setzt `![](upload:<id>)` an die Cursor-Position, sobald das API die Id kennt; darunter der Fortschritt mit „Abbrechen“. Abbrechen oder ein Fehler nimmt den Platzhalter wieder heraus. Ohne Alt-Text in der Klammer meldet das Feld „Ein Bild hat keinen Alt-Text“ in dieser Sprache. Drag-and-drop und Einfügen von Bildern bleiben wie oben entschieden für später
  - Fehlende Felder in Blocks: Punkt an Block, Spalten-Block und Galerie-Bild; „Zum Feld“ öffnet den Block einer Spalte oder wählt das Galerie-Bild und fokussiert das Feld, sonst das Nächste darum. Der Dialog nennt den Ort genau („Block 3 · Spalten · Spalte 1 · Link-Button (EN)“, „Block 4 · Galerie · Bild 1 (DE, leer)“). Feld-Ids folgen dem Pfad (`page-blocks-3-columns-0-1-label`)
  - E2E `tests/user/blocks.spec.ts`: alle neun Formulare, Bild im Markdown, Galerie mit zwei Bildern, Pfeiltasten in der Tabelle, Duplizieren, Löschen mit Rückgängig, Verschieben, fehlende Übersetzungen in Markdown, Spalte, Galerie und Tabelle mit „Zum Feld“, Zeile und Spalte entfernen mit Rückgängig, Veröffentlichen, gespeicherte Reihenfolge; Beschreibung der Collection mit Bild ohne und mit Alt-Text. Inhalt auf allen Geräten

### E2E (`apps/e2e`, `E`)

**E1 – Von der Collection bis zur Website**
- Ablauf nur über die Oberflächen: Multiton „Projekte“ mit Status anlegen und einblenden, Unterseite mit Titelbild, Markdown mit Bild, Galerie und Eigenschaft, veröffentlichen, in Übersicht und Unterseite beider Sprachen sehen, Entwurf ändern, im Draft-Modus sehen, Website unverändert, veröffentlichen, Slug ändern, alter Link leitet um
- Alle neuen Seiten in vier Geräten und beiden Themes (`onEveryDevice`)
- Umgesetzt:
  - E2E `tests/user/collection-flow.spec.ts`, nur über Dashboard und Website (das API räumt am Ende auf): Multiton mit Auswahl „Status“ auf Karten und als Filter anlegen und einblenden; Unterseite mit Titelbild, Teaser und Status, Markdown mit Bild und Alt-Text in beiden Sprachen, Galerie mit zwei Bildern und Eigenschaft-Block; veröffentlichen; Übersicht mit markierter Navigation und Unterseite auf Deutsch und Englisch; Entwurf ändern und speichern, „Im Web ansehen“ öffnet den Draft-Modus im neuen Tab, ein anderer Browser sieht weiter den veröffentlichten Stand; veröffentlichen, die Website zeigt es nach dem Purge; Slug ändern, der alte Link führt auf den neuen
  - Die neuen Seiten in vier Geräten und beiden Themes: Dashboard in `collections`, `pages` und `blocks.spec.ts`, Website in `website-pages`, `draft-mode` und hier die englische Unterseite

## Reihenfolge

```
P1 ─▶ P2 ─▶ P3 ───────────────────────────┐
P1 ─▶ A1 ─▶ A2 ─▶ A3 ─▶ A4 ─▶ A5 ─▶ A6 ─▶ A7
                   └─▶ W2       └─▶ W3 ─▶ W4 ─▶ W5 ─┐
X1 ──────────────────────────────────┘                  ├─▶ E1
X2 ─▶ D1 ─▶ D2 ─▶ D3 ───────────────────────────────────┘
```

| Slice | braucht |
| --- | --- |
| A1 | P1; bringt den Key der Website mit, damit `develop` grün bleibt |
| W1 | A1; der Purge-Webhook dazu kommt mit A6 |
| W2 | A3 |
| W3 | P3, A5, X1 |
| D1 | X2, A1 |
| D2 | A2, A3 |
| D3 | A4, P3 |
| E1 | W5, D3 |

## Fertig, wenn

- [x] Eine Multiton- und eine Singleton-Collection lassen sich im Dashboard anlegen, einstellen, einblenden und sortieren
- [x] Eine Unterseite mit allen 9 Blocks erscheint nach dem Veröffentlichen in Übersicht und Unterseite, in beiden Sprachen unter ihren Slugs
- [x] Veröffentlichen ist mit einer fehlenden Übersetzung oder einem leeren Pflichtfeld nicht möglich, und das Dashboard zeigt das Feld
- [x] Ein Entwurf ist nur im Draft-Modus sichtbar; dort mit `noindex` und ohne Cache
- [x] Nach einer Umbenennung führt der alte Link mit 301 auf den neuen; eine zurückgenommene Unterseite ist eine 404 und lässt sich wieder veröffentlichen
- [x] Markdown kann kein HTML und keine Skripte in die Website bringen
- [x] Meta, OG, JSON-LD, Sitemap, `robots.txt`, `hreflang` und Canonical stimmen für jede Art von Seite; ein unbekannter Pfad ist eine echte 404
- [x] Ein Bild bleibt, solange Entwurf, veröffentlichter Stand oder eine der 20 Versionen es nutzt
- [x] `/public/v1` antwortet nur mit Key; der Key steht nur auf dem Server der Website
- [x] Jede Route antwortet `anonymous`, `consumer` und `user` wie deklariert
- [x] `pnpm check` und `pnpm e2e` sind grün, in vier Geräten, beiden Themes und beiden Sprachen
- [x] Jeder Slice wurde geprüft und auf `develop` committet; ein PR von `develop` nach `main` ist offen ([#10](https://github.com/jannegoebel/jannegoebel.de/pull/10))

## Von dir benötigt

- **Vor W3:** Freigabe der Designs aus X1
- **Vor D1:** Freigabe der Designs aus X2

Nicht nötig in dieser Phase: Zugänge, Accounts oder DNS.
