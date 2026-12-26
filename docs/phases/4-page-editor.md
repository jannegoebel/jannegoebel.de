# Phase 4 – Seiteneditor

Ziel: Eine Page entsteht in einem Editor, der von selbst speichert und daneben zeigt, wie sie auf der Website aussieht. Blocks lassen sich ziehen, auch in Spalten und heraus; Bilder kommen per Drag-and-drop oder Paste in den Text; alte Versionen lassen sich ansehen und wiederherstellen; Vorlagen werden im Dashboard gepflegt. Siehe [plan.md](../plan.md#4--seiteneditor), [app.md](../app.md#seiteneditor-und-vorschau), [ADR 0002](../adr/0002-monorepo-gemeinsame-blocks.md) und [ADR 0005](../adr/0005-uebersetzung-pro-feld.md).

Grundlage ist der Page-Editor aus [Phase 3](./3-collections-pages.md): Block-Formulare, `missingFields` im Browser, `revision` gegen einen zweiten Tab, lokale Sicherung. Das API kann Versionen und Vorlagen schon; neu sind dort nur wenige Regeln, die Autosave braucht. Die Website ändert ihr Aussehen nicht.

## Entscheidungen dieser Phase

### Aufbau des Editors

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Zwei Spalten | Ab `md` (1150 px, wo auch die Sidebar erscheint) links Bearbeiten in `editor-pane` (28rem, auf 4K 36rem), rechts die Vorschau. Darunter eine Spalte | `PageEditor` im [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS) |
| Tabs | Links „Inhalt“ und „Einstellungen“ wie heute; die Vorschau bleibt bei beiden stehen. Unter `md` ist „Vorschau“ der dritte Tab, statt eines zweiten Umschalters über den Tabs | Titel, Titelbild und Eigenschaften stehen in den Einstellungen und ändern die Vorschau genauso. Weicht von `PageEditorPreview` ab |
| Block-Liste | Eine Zeile pro Block mit Griff, Typ-Icon, Name, Kurzinhalt, Punkt und Menü. Das Formular öffnet sich **unter der Zeile**, eins zur Zeit; beim Ziehen klappt es zu | Das Design zeigt den Inspector unter der ganzen Liste. Bei 20 Blocks läge er weit weg von seiner Zeile, auf dem iPhone außerhalb des Bildschirms. Blocks in Spalten öffnen sich seit Phase 3 schon so |
| Verschieben | dnd-kit wie bisher (`@dnd-kit/core` 6): ein `DndContext` für die Page und alle Spalten. Die Zeilen bleiben beim Ziehen stehen, eine Linie zeigt die Einfügestelle. Ziehen geht innerhalb und zwischen den Listen; ein Spalten-Block und eine volle Spalte (20 Blocks) nehmen nichts an, was sie nicht dürfen. Die Tastatur sortiert innerhalb einer Liste; „In Spalte 1 verschieben“ und „Aus den Spalten“ stehen im Menü der Zeile | Pfeiltasten über Listengrenzen sind schwer anzusagen und zu testen; ein Menüpunkt ist eindeutig und geht auch auf dem Telefon. `@dnd-kit/react` ist noch bei 0.x |
| Aktionen | Hoch und Runter entfallen (Griff und Tastatur), Duplizieren und Löschen bleiben, mit „Rückgängig“ im Toast. „Block“ (+) fügt nach dem offenen Block ein, sonst am Ende | |
| Formulare | Bleiben von Hand geschrieben und im Dashboard (`src/components/blocks/`). Sie werden **nicht** aus den Schemas erzeugt und wandern nicht nach `packages/blocks` | Alle neun gibt es, sie sind freigegeben und getestet. Ein Generator bräuchte für Galerie, Tabelle, Spalten und Markdown ohnehin Sonderfälle, und `packages/blocks` hinge am Dashboard. Ändert [app.md](../app.md#blocks-v1) und [ADR 0002](../adr/0002-monorepo-gemeinsame-blocks.md) |
| Breite der Formulare | Zweispaltige Felder richten sich nach ihrer Spalte (Container Queries), nicht nach dem Fenster | `md:grid-cols-2` greift heute genau dann, wenn die Spalte auf 28rem schrumpft |

### Live-Vorschau

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Datenpfad | Die reine Auflösung einer Page (Titel, Titelbild, Logo, Karten-Eigenschaften, Blocks, SEO) zieht aus `modules/website/service.ts` des API nach `packages/blocks`. Das API ruft sie mit Daten aus der Datenbank auf, die Vorschau im Browser mit dem Entwurf im Speicher | Ein Datenpfad, aber ohne Anfrage pro Tastendruck. Heute teilen sich beide nur `resolveBlocks`. Ändert [app.md](../app.md#seiteneditor-und-vorschau) |
| Kopf der Page | `PageHead.astro` und die Rahmen aus `Subpage.astro` und `Singleton.astro` werden eine React-Komponente `PageView` in `packages/blocks`; Website und Vorschau rendern sie | Sonst gäbe es den Kopf zweimal. Das HTML der Website bleibt gleich |
| Rahmen | iframe ohne Adresse auf derselben Origin, gerendert mit `createPortal`; dazu ein eigenes Stylesheet aus Tokens, Schriften, `blocks.css` und den Tailwind-Klassen von `packages/blocks`. Den Base-Layer aus `global.css` der Website teilen beide | [ADR 0002](../adr/0002-monorepo-gemeinsame-blocks.md): kein Reload, isoliertes CSS, Media-Queries wirken wie auf dem Gerät |
| Umfang | Der Inhalt der Page mit dem Abstand von `main`, ohne Navigation und Footer. Links sind ohne Wirkung, die Galerie öffnet keine Lightbox | Navigation, Footer und Skripte gehören Astro; „Im Web ansehen“ zeigt sie |
| Geräte | iPhone, iPad, MacBook und 4K in echter Breite und Höhe, in die Fläche skaliert, höchstens 1:1; die Wahl bleibt im Browser gespeichert | [Referenz-Geräte](../app.md#referenz-geräte) |
| Sprache | Ein Umschalter für Felder und Vorschau: Wer Englisch schreibt, sieht Englisch | Zwei unabhängige Sprachen führen dazu, dass man die falsche Fassung ansieht |
| Theme | Folgt dem Dashboard | Ein weiterer Umschalter lohnt nicht; „Im Web ansehen“ hat einen |
| Auswahl | Ein Klick auf einen Block in der Vorschau öffnet sein Formular; ein geöffneter Block rückt in der Vorschau in den Blick | Klicks muss die Vorschau wegen der Links ohnehin abfangen. Nur dort tragen Blocks ihre Id, nicht auf der Website |
| Bilder | `GET /internal/v1/uploads?ids=…` liefert die Bilder einer Page auf einmal und füllt den Cache, aus dem auch die Felder lesen | Heute fragt jedes Feld einzeln; eine Galerie mit 30 Bildern wären 30 Anfragen |

### Speichern

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Autosave | 1,5 Sekunden nach der letzten Änderung, beim durchgehenden Tippen spätestens alle 10 Sekunden. Immer nur eine Anfrage; was währenddessen dazukommt, geht mit der nächsten. Dieselbe Route wie bisher (`PUT …/draft` mit `revision`) | [app.md](../app.md#page) |
| „Speichern“ | Der Button entfällt, Strg/⌘ + S speichert sofort. Status in der Leiste: „Speichert …“, „Gespeichert“, „Nicht gespeichert“ mit Grund. Der Toast entfällt | |
| Text beim Tippen | Der Entwurf auf dem Bildschirm wird nach dem Speichern nie ersetzt; verglichen wird mit dem, was gesendet wurde | Das API trimmt Texte. Heute übernimmt der Editor dessen Antwort: Mit Autosave verschwände das Leerzeichen am Ende, sobald man kurz nachdenkt |
| Ungültiger Entwurf | Der Browser prüft vor dem Senden mit `pageContentSchema`. Passt etwas nicht (halbe URL) oder lehnt das API ab (`slug_taken`), steht das Problem am Feld und der Status sagt „Nicht gespeichert“; der Editor springt nicht hin. Gespeichert wird wieder, sobald es passt | Der Entwurf geht als Ganzes ins API. Ein Sprung mitten im Tippen wäre schlimmer als der Fehler |
| Lokale Sicherung | Bleibt, für alles, was noch nicht gespeichert ist: ohne Netz, ungültig oder der Tab geht zu | Autosave ersetzt sie nicht, wenn das API nicht antwortet |
| Ohne Netz | Neue Versuche nach 5, 15 und 30 Sekunden, dann alle 30, und sofort bei `online` | |
| Verlassen | Speichert erst und geht dann ohne Frage; gefragt wird nur, wenn das nicht geht | |
| Veröffentlichen, Verwerfen, Wiederherstellen | Warten auf ein laufendes Speichern; Veröffentlichen und „Im Web ansehen“ speichern vorher. `POST …/publish` nimmt die `revision` und antwortet sonst `page_conflict` | Heute veröffentlicht ein Tab still, was ein anderer zuletzt gespeichert hat. Mit Autosave passiert das leichter |
| Geänderte Eigenschaften | Passt eine Änderung an den Eigenschaften einer Collection die Entwürfe an, steigt deren `revision` | Heute steigt sie nicht: Ein offener Editor würde die alten Werte zurückschreiben wollen und an `validation_failed` hängen bleiben, statt den Konflikt zu zeigen |
| Gelöschte Eigenschaft im Block | Ein Block, dessen Eigenschaft es nicht mehr gibt, verhindert in Unterseiten und Vorlagen weder Speichern noch Veröffentlichen; er zeigt nichts, und der Editor sagt es. `property_not_found` gilt nur noch für Singletons | So steht es in [Phase 3](./3-collections-pages.md#blocks-und-markdown), das API lehnt den Entwurf aber ab. Mit Autosave ließe sich die ganze Page nicht mehr speichern |

### Markdown-Feld

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Bibliothek | **CodeMirror 6** mit der Live-Vorschau daneben, abgenommen in S1 | Siehe Vergleich unten |
| Umfang | Hervorhebung der Syntax, Zeilenumbruch, Undo, ⌘B, ⌘I und ⌘K, Listen setzen sich mit Enter fort. Keine Toolbar, keine Vorschau im Feld | Die Vorschau steht daneben |
| Bilder | Drag-and-drop, Paste und „Bild einfügen“, auch mehrere auf einmal. Während des Uploads steht an der Stelle ein Platzhalter, der nicht zum Text gehört; `![](upload:<id>)` kommt erst hinein, wenn das Bild `ready` ist | Heute steht die Id sofort im Text. `uploads.sync` lehnt Entwürfe mit unfertigen Bildern ab (`upload_not_ready`), Autosave liefe also bei jedem Upload in einen Fehler |
| Verwendung | Markdown-Block und Beschreibung einer Collection, wie das heutige Feld; nachgeladen erst mit einem solchen Feld | |

Vergleich, am 25.12.2026 gemessen (esbuild, minifiziert, gzip):

| | CodeMirror 6 | Milkdown/Crepe |
| --- | --- | --- |
| Größe | 106 kB mit `@lezer/markdown` direkt, 180 kB mit `@codemirror/lang-markdown` | 378 kB beim Start, 949 kB mit allen nachgeladenen Teilen (ohne LaTeX und Code-Editor) |
| Abhängigkeiten | keine fremden | bringt Vue, KaTeX und selbst CodeMirror mit |
| Gespeicherter Text | bleibt, wie er geschrieben ist | wird aus dem Dokument neu erzeugt. Mit `remark-stringify`, auf dem Milkdown aufbaut, wird aus `- eins` schon `* eins` und aus `__fett__` `**fett**` |
| Bilder `upload:<id>` | Text wie jeder andere | braucht einen eigenen Knoten |
| Dafür | – | WYSIWYG; mit der Vorschau daneben kaum noch ein Vorteil |

### Versionen und Vorlagen

| Thema | Entscheidung | Warum |
| --- | --- | --- |
| Versionen | „Versionen“ in der Leiste (unter `md` im Menü) ersetzt links die Tabs durch die Liste; in der Adresse steht `?versions`. Eine Zeile nennt Zeitpunkt, Anzahl der Blocks und was sich gegenüber der vorigen geändert hat („6 Blocks · Titel, Blocks“); die veröffentlichte ist markiert | `VersionHistory`; die Vorschau rechts ist schon da |
| Ansehen | Die Version erscheint in der Vorschau mit einem Streifen „Version vom 02.11.2026, 18:30“, „Als Entwurf wiederherstellen“ und „Zurück zum Entwurf“ | Kein zweiter Rahmen, alle Geräte und beide Sprachen |
| Vergleich | Das API liefert zu jeder Version `blocks` (Anzahl) und `changes` (`title`, `blocks`, `properties`, `settings`) gegenüber der vorigen; die älteste gespeicherte hat keine | Die Liste liest die Versionen ohnehin ganz. Ein Vergleich Zeile für Zeile lohnt sich nicht |
| Wiederherstellen | Fragt nach und sagt, ob Unveröffentlichtes verloren geht. Der **Slug bleibt der heutige**, alles andere kommt aus der Version | Sonst zöge die Seite beim nächsten Veröffentlichen unbemerkt auf ihre alte Adresse um, oder der alte Slug gehört längst einer anderen Seite |
| Vorlagen | Tab „Vorlagen“ in den Einstellungen eines Multitons: Liste, anlegen, umbenennen, duplizieren, löschen. Eine Vorlage öffnet denselben Block-Editor mit Vorschau, ohne Tab Einstellungen | |
| Vorlage aus einer Page | „Als Vorlage speichern“ im Menü der Unterseite kopiert ihre Blocks | So entstehen Vorlagen meistens |
| Speichern einer Vorlage | Mit „Speichern“, ohne Autosave, wie die Einstellungen der Collection | Eine Vorlage hat keinen Entwurf und keine Versionen; jede Änderung gilt sofort für neue Unterseiten |

### Nicht in dieser Phase

Inhaltsverzeichnis, Fokuspunkt und Zuschnitt, Undo über die ganze Page, Vergleich zweier Versionen im Detail, Vorschau der Übersicht, Blocks zwischen Pages kopieren, Medienübersicht, gemeinsames Bearbeiten.

### Routen und Fehlercodes

Keine neuen Fehlercodes, Variablen oder Ports.

| Route | Änderung |
| --- | --- |
| `GET /internal/v1/uploads?ids=` | Neu: bis zu 200 Uploads auf einmal; unbekannte fehlen in der Antwort |
| `POST /internal/v1/pages/{id}/publish` | Body `{ revision }`; veraltet ergibt `page_conflict` |
| `POST /internal/v1/pages/{id}/discard` | Body `{ revision }`, wie beim Veröffentlichen |
| `GET /internal/v1/pages/{id}/versions` | `blocks` und `changes` pro Version |
| `POST …/versions/{versionId}/restore` | Behält den Slug des Entwurfs; Body `{ revision }`, wie beim Veröffentlichen |

## Slices

Jeder Slice ist ein Commit auf `develop`. Du prüfst ihn, bevor er committet wird.

### Design und Spike

**X1 – Dashboard**
- Im [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS) anpassen: `PageEditor`, `PageEditorPreview`, `BlockList`, `PreviewFrame`, `VersionHistory`, `MarkdownField`, `SaveStates`. Sie stammen aus Phase D und kennen Tab Einstellungen, Formular unter der Zeile und Status ohne „Speichern“ noch nicht
- Ergänzen:
  - Ziehen in eine Spalte und heraus, leere Spalte als Ziel, Menü einer Zeile
  - Formulare aller neun Typen in 28rem Breite (Tabelle und Galerie sind die engen)
  - Vorschau in allen vier Geräten, ohne Blocks, beim Laden der Bilder
  - Version ansehen und wiederherstellen; Vorlagen: Liste, leer, Editor, „Als Vorlage speichern“
  - „Nicht gespeichert“ mit Grund: ohne Netz, ungültiges Feld, Konflikt
- Prüfung: alle Zustände in den vier Referenz-Geräten und beiden Themes; **du gibst sie frei, bevor D2 beginnt**
- Umgesetzt und am 25.12.2026 freigegeben: alle genannten Karten, dazu neu `PageVersions`, `PageVersionPreview`, `PageTemplates`, `PageTemplateEditor` und `TemplateDialogs`. Dabei entschieden:
  - Spalten zeigen ihre Blocks immer, auch geschlossen; sonst gäbe es beim Ziehen kein Ziel
  - „Im Web ansehen“ sitzt in der Leiste der Vorschau; bei einer alten Version und bei Vorlagen fehlt es
  - Auf dem iPhone hat die Leiste zwei Zeilen: oben Titel und Zustand, unten Status, Menü und „Veröffentlichen“
  - „Nicht gespeichert“ ist ein Button; ein Popover nennt Grund und Aktion
  - Die Liste der Versionen beginnt mit „Entwurf“. „Veröffentlichen“ ist deaktiviert, solange eine Version zu sehen ist; wiederhergestellt wird nur über den Streifen
  - Formulare werden ab 30rem Breite ihrer Spalte zweispaltig
  - Die Vorschau beginnt mit MacBook, unter `md` mit iPhone
  - Vorlagen stehen nach Namen sortiert, ohne Griff
  - Ein Bild landet unter der Zeile des Cursors, auf einer leeren Zeile an ihrer Stelle

**S1 – Spike Markdown-Editor**
- CodeMirror als Prototyp unter `/dev/markdown-editor` im Dashboard: Hervorhebung, Bild per Drop und Paste mit Platzhalter, DE und EN, beide Themes
- Fällt durch, wenn eins davon nicht geht: Tippen, Autokorrektur, Auswählen und Diktieren in Safari auf dem iPhone; Paste eines Fotos dort; Label, Fehlertext und Tab zum Verlassen mit Tastatur und VoiceOver; Playwright kann das Feld füllen
- Nur dann kommt Milkdown an die Reihe, sonst bleibt das `Textarea` mit Drop und Paste der Rückfall
- Ergebnis hier und in [app.md](../app.md#seiteneditor-und-vorschau) festhalten; **du probierst ihn auf deinem iPhone**
- Umgesetzt und am 25.12.2026 auf dem iPhone abgenommen (Tippen, Autokorrektur, Auswählen, Diktieren, Foto einfügen, VoiceOver); es bleibt bei CodeMirror:
  - `src/components/markdown-editor/` mit `@lezer/markdown` direkt; eigener Chunk, 107 kB gzip. `/dev/markdown-editor` liegt außerhalb von `_app` und braucht weder Anmeldung noch API; Uploads sind vorgetäuscht
  - Jede Sprache hat ihren eigenen Editor mit eigenem Undo und eigenen Uploads. Tab verlässt das Feld. Die Auswahl zeichnet der Browser; Autokorrektur und Rechtschreibprüfung, die CodeMirror ausschaltet, sind wieder an
  - Steht neben dem Bild auch Text in der Zwischenablage (Word), gewinnt der Text
  - `@codemirror/view` verliert seit 6.44.0 beim Tippen den Zeilenumbruch, wenn hinter dem Zeilenende ein Block-Widget steht. Der Platzhalter hängt deshalb am Anfang der nächsten Zeile; ein E2E-Test hält das fest
  - `value` kommt manchmal erst zurück, wenn schon die nächste Änderung im Editor steht. Der Editor merkt sich deshalb, was er selbst gemeldet hat, und überschreibt damit nichts Neueres; auch dafür gibt es einen E2E-Test
  - CodeMirror fügt seine Styles als `<style>` ein; die CSP in Phase 6 muss das erlauben (Nonce über `EditorView.cspNonce`)
  - E2E `tests/markdown-editor.spec.ts`: Füllen, Tippen, Listen, Kürzel, Label, Fehler, Tab, Paste, Drop, Abbrechen, Fehler, beide Sprachen; einmalig auch in WebKit gelaufen. Tippen, Autokorrektur, Diktieren und VoiceOver auf iOS prüft nur das Gerät

### Pakete (`P`)

**P1 – Auflösung und `PageView` teilen**
- `resolvePageContent` in `packages/blocks`, aufgerufen vom API; `PageView` für Unterseite und Singleton, benutzt von der Website; Blocks tragen auf Wunsch ihre Id
- Tests: Die Antworten von `resolve` bleiben Zeichen für Zeichen gleich (bestehende Tests ohne Änderung); `PageView` mit und ohne Titelbild, Logo, Datum und Eigenschaften; ohne den Wunsch steht keine Id im HTML
- E2E der Website bleibt grün; Screenshots vorher und nachher verglichen
- Umgesetzt:
  - `@jg/blocks/page` mit `resolvePageContent`, `pageUploads` und `shownProperties` (Karten der Übersicht); Id, Datum und `modifiedAt` ergänzt das API. `PageView` in `@jg/blocks/render`; `PageHead.astro` entfällt
  - Mit `blockIds` steht jeder Block, auch in Spalten, in einem Element mit `data-block` und `display: contents`. Es hat keinen eigenen Rahmen: Zum Scrollen und Markieren nimmt D4 dessen erstes Kind
  - Verglichen an neun festen Pages gegen ein nachgestelltes API: 72 Screenshots (vier Geräte, beide Themes) bytegleich. Im HTML steht nur der `preload`-Link des ersten Bilds, den React selbst einfügt, jetzt vor dem `<article>` statt darin

**P2 – Stylesheet der Vorschau**
- Base-Layer der Website als `@jg/tokens/base.css`; Einstieg `preview.css` im Dashboard, als eigene Datei gebaut
- Prüfung: Das CSS des Dashboards ändert sich nicht, IBM Plex Mono lädt erst mit der Vorschau
- Umgesetzt:
  - `@jg/tokens/base.css` ist von Hand geschrieben und enthält auch die `dark`-Variante. `src/preview.css` scannt nur `packages/blocks` (`source(none)`), kommt über `?url` als eigene Datei und ist 6 kB groß (gzip)
  - Dazu schon hier das nackte Dokument für D4, damit sich das Stylesheet prüfen lässt: `PreviewDocument` (iframe mit Portal, Sprache und Theme), zu sehen unter `/dev/preview`. Es nutzt `srcDoc` statt eines leeren iframes, weil der Browser ohne Doctype im Quirks Mode anders umbricht als die Website
  - Verglichen: Das gebaute CSS von Dashboard und Website ist bytegleich wie vorher. Fünf Pages, einmal mit dem CSS der Website und einmal mit `preview.css`, haben in vier Geräten und beiden Themes dieselben berechneten Styles und Pixel
  - E2E `tests/preview.spec.ts`: gleiche Grundlage wie die Website, die des Dashboards bleibt; die Schrift lädt erst beim Öffnen; Sprachwechsel ohne Reload

### API (`A`)

**A1 – Regeln für Autosave**
- `revision` beim Veröffentlichen; `revision` steigt, wenn Eigenschaften einen Entwurf anpassen; Blocks mit gelöschter Eigenschaft; `GET /uploads?ids=`
- Tests: Zwei Tabs, der ältere veröffentlicht und bekommt `page_conflict`; eine Eigenschaft löschen, während ein Entwurf offen ist, ergibt `page_conflict` statt `validation_failed`; derselbe Entwurf neu geladen lässt sich speichern und veröffentlichen, auch mit dem Block; ein Entwurf ohne Werte dieser Eigenschaft behält seine `revision`; ein Singleton lehnt Eigenschaft-Blocks weiter ab
- Umgesetzt:
  - `saveDraft` und `publish` prüfen zuerst die `revision`, dann den Inhalt; `publish` prüft sie beim Schreiben noch einmal. Ein veralteter Entwurf ist so immer `page_conflict`
  - Eine geänderte Eigenschaft fasst nur Entwürfe an, deren Werte sich dadurch ändern
  - `GET /uploads?ids=a,b` antwortet in der Reihenfolge der Ids, jede einmal, auch mit Uploads, die noch nicht `ready` sind; mehr als 200 ergibt `validation_failed`
  - Das Dashboard schickt die `revision` beim Veröffentlichen. „Neu laden“ nach einem Konflikt lädt auch die Collection, sonst kennt der Editor die gelöschte Eigenschaft noch

**A2 – Versionen**
- `blocks` und `changes` in der Liste; Wiederherstellen behält den Slug
- Tests: jede Art von Änderung einzeln und zusammen; älteste Version nach der 21.; Wiederherstellen, wenn der alte Slug vergeben ist
- Umgesetzt:
  - `settings` ist alles in `meta` außer dem Titel, also auch Slug, Teaser, Titelbild und SEO. `blocks` zählt wie der Editor („Block n von m“): Blocks in Spalten zählen nicht mit
  - Die älteste gespeicherte Version hat `changes: null`. Eine leere Liste gibt es auch: nach Zurücknehmen und erneutem Veröffentlichen ohne Änderung
  - `GET …/versions/{versionId}` zeigt die Version unverändert, auch mit ihrem alten Slug; nur das Wiederherstellen behält den des Entwurfs

### Dashboard (`D`)

**D1 – Markdown-Feld**
- CodeMirror statt `Textarea` in `MarkdownField`, mit Drop, Paste und Platzhalter
- E2E: Bild ziehen, einfügen und auswählen; Abbrechen und Fehler lassen keinen Text zurück; während des Uploads weitertippen setzt das Bild an die richtige Stelle
- Umgesetzt:
  - `MarkdownField` lädt den Editor erst, wenn ein solches Feld erscheint. Beide Sprachen bleiben beim Umschalten erhalten, mit Undo und laufenden Uploads
  - „Bild einfügen“ setzt an die Schreibmarke, Drop an die Stelle unter dem Zeiger; eine Linie zeigt sie. Bilder ohne Alt-Text meldet das Feld unter dem Text
  - Ändert sich der Wert von außen, etwa nach „Neu laden“, ersetzt der Editor nur den geänderten Teil, ohne Eintrag im Undo
  - E2E `tests/user/markdown-field.spec.ts` mit echten Uploads

**D2 – Editor mit Block-Liste**
- Zwei Spalten, Zeilen mit Formular darunter, Ziehen zwischen Page und Spalten, Menü der Zeile, Container Queries. Die rechte Spalte bleibt bis D4 leer und deshalb ausgeblendet
- E2E: in eine Spalte und heraus mit Maus und über das Menü, sortieren mit der Tastatur; „Zum Feld“ öffnet Zeile und Spalten-Block; jedes Formular in 28rem ohne Überlauf
- Umgesetzt:
  - Eine Spalte wie bisher; die zweite kommt mit der Vorschau in D4. Die Formulare richten sich schon nach ihrer eigenen Breite
  - `block-tree.ts` enthält das Verschieben, Einfügen und Entfernen als reine Funktionen, `block-list.tsx` das Ziehen. Ansagen für Screenreader kommen von der Liste selbst, weil dnd-kit nur die Zeile unter dem Zeiger kennt, nicht die Einfügestelle
  - Einmal geöffnete Formulare bleiben beim Zuklappen und beim Wechsel zu „Einstellungen“ erhalten, mit Undo und laufenden Uploads. Nur ein Block, der in eine andere Liste zieht, beginnt neu: Ein laufender Upload darin bricht ab
  - Die gezogene Zeile richtet sich nach dem Zeiger. Klappt beim Aufnehmen ein Formular darüber zu, läge sie sonst um dessen Höhe daneben
  - „Rückgängig“ nimmt nur das Duplizieren oder Löschen zurück, nicht, was danach geändert wurde
  - `node --test` im Dashboard gibt es schon hier statt in D3, für `block-tree.ts`
  - E2E `tests/user/block-list.spec.ts`

**D3 – Autosave**
- Speichern als eigener Hook, getrennt vom Editor (`page-editor.tsx` hat heute 800 Zeilen); Status, Prüfung vor dem Senden, neue Versuche, Verlassen
- Tests des Ablaufs mit gestellter Zeit: Pause und Höchstabstand, eine Anfrage zur Zeit, Änderung während des Speicherns, Leerzeichen am Ende, ungültig und wieder gültig, Konflikt, ohne Netz
- E2E: tippen, neu laden, alles da; Leerzeichen bleibt; halbe URL; zwei Tabs; offline und wieder online; Verlassen ohne Frage
- Umgesetzt:
  - `src/lib/content/autosave.ts` enthält den Ablauf ohne React, damit er sich mit gestellter Zeit testen lässt (`test/autosave.test.ts`); `use-autosave.ts` verbindet ihn mit dem Editor, `save-status.tsx` zeigt Status und Erklärung
  - Geht nur die Antwort auf ein Speichern verloren, ist das kein Konflikt: Kommt danach `page_conflict`, lädt der Editor die Page und vergleicht sie mit dem, was er gesendet hat
  - Gespeichert wird auch, sobald der Tab in den Hintergrund geht. Schließt man ihn, bevor alles gespeichert ist, fragt der Browser nach; der Stand liegt in jedem Fall in der Sicherung
  - Eine angebotene Sicherung bleibt, bis man sie wiederherstellt oder verwirft, auch wenn inzwischen etwas anderes gespeichert wurde
  - Screenreader hören nur, was nicht gespeichert ist. „Gespeichert“ nach jeder Pause würde beim Schreiben stören
  - Schreibzugriffe im ganzen Dashboard scheitern ohne Netz sofort (`networkMode: "always"`). TanStack Query hielte sie sonst an und schickte sie später, mit einer veralteten `revision`
  - Verlassen ohne Netz: Wurde das Ziel in dieser Sitzung noch nie geöffnet, fehlt sein Code und der Browser zeigt seine Fehlerseite. Die Änderungen liegen dann in der Sicherung
  - Dabei behoben: Versteckte Datei-Inputs verlängerten das Dokument, sodass sich Leiste und Navigation wegscrollen ließen; auf der Website tat das die Ansage der Streifen. `expectNoHorizontalOverflow` prüft das jetzt mit
  - E2E `tests/user/autosave.spec.ts`

**D4 – Live-Vorschau**
- iframe mit Portal, Geräte, Skalierung, Sprache, Theme, Auswahl in beide Richtungen, Tab „Vorschau“ unter `md`
- E2E: Tippen erscheint ohne Reload und ohne Anfrage ans API; Media-Queries folgen dem Gerät; der Inhalt der Vorschau stimmt mit dem Draft-Modus der Website überein (gleicher Text, gleiche Bilder); Klick auf Block und Link
- Umgesetzt:
  - `src/components/preview/`: `PagePreview` löst den Entwurf mit `resolvePageContent` auf, `PreviewFrame` skaliert das Gerät, `PreviewContent` fängt Klicks ab und umrandet den offenen Block. Welcher Block offen ist, weiß jetzt der Editor statt der Block-Liste
  - Verglichen wird im E2E-Test jedes Element: Text, Bildquelle, Position, Größe, Schriftgröße und Farbe sind in allen vier Geräten gleich wie auf der Website im Draft-Modus
  - Einzelne Abfragen nach Bildern werden gesammelt (`batched`): Was Felder und Vorschau im selben Moment brauchen, geht als eine Anfrage an `GET /uploads?ids=`
  - „Im Web ansehen“ steht nur noch über der Vorschau, unter `md` also in ihrem Tab. Der Titel in der Leiste ist kleiner, wie im Design
  - Felder und Hinweise richten sich nach der Breite ihrer Spalte: Die Einstellungen sind auf dem MacBook einspaltig, auf iPad und 4K zweispaltig
  - Die Umrandung nutzt `accent-ink` der Website: hell dasselbe Orange wie `primary`, dunkel heller, weil `primary` sich dort nur schwach von Schwarz abhebt
  - Ein iframe schluckt den Zeiger; beim Ziehen eines Blocks oder Markieren von Text ist es deshalb für den Zeiger durchlässig. Strg/⌘ + S gilt auch, wenn der Fokus in der Vorschau liegt; eine dort fallen gelassene Datei bewirkt nichts
  - Ein Entwurf darf ungültig sein: Ein Jahr mit fünf Ziffern erscheint, wie es getippt ist. Lässt sich ein Stand gar nicht zeigen, sagt das die Vorschau, und der Editor läuft weiter
  - Der Tag einer Unterseite (`subpageDay`, `dayOf`) kommt aus den Paketen, damit API und Vorschau dieselbe Regel haben
  - Karussell (Rückmeldung zu D4): ein Bild zur Zeit in voller Spaltenbreite, darunter zentriert die Buttons mit „1 / 3“ statt eines angeschnittenen zweiten Bilds. Das Blättern liegt in `@jg/blocks/carousel` und läuft auf der Website und in der Vorschau; ein Klick auf einen der Buttons öffnet dort kein Formular. Ohne JavaScript scrollt es mit Scrollleiste
  - Im Dev-Server lädt das iframe sein Stylesheet nach, wenn sich ein Renderer ändert: Vite tauscht Stylesheets nur im Hauptdokument, neue Klassen blieben sonst bis zum Neuladen ohne Wirkung
  - E2E `tests/user/live-preview.spec.ts`

**D5 – Versionen**
- Liste, Ansehen in der Vorschau, Wiederherstellen mit Rückfrage
- E2E: drei Versionen, die erste ansehen, wiederherstellen, Website unverändert, veröffentlichen
- Umgesetzt:
  - `versions.tsx` (`VersionList`, `VersionStrip`) und `use-versions.ts` neben dem Editor. Tabs und Formulare bleiben hinter der Liste stehen, mit offenem Block, Undo und laufenden Uploads
  - Adresse: `?versions=true` für die Liste, `?versions=<id>` für eine Version; auch `?versions` allein öffnet sie. Unter `md` ist jede ein eigener Schritt für „Zurück“ im Browser
  - „Entwurf“ in der Liste zeigt ab `md` den Entwurf in der Vorschau; darunter schließt er die Versionen, denn der Entwurf ist dort der Editor selbst. Die Zeile sagt „nicht veröffentlicht“ oder „wie veröffentlicht“
  - Eine Version, die sich nicht von der vorigen unterscheidet (nach Zurücknehmen und erneutem Veröffentlichen), sagt „ohne Änderung“
  - Die Rückfrage nennt die Adresse, die bleibt, und den Verlust nur, wenn der Entwurf vom veröffentlichten Stand abweicht. Fehlt die Version oder das Netz, steht das im Streifen statt „Als Entwurf wiederherstellen“
  - „Verwerfen“ im Menü trägt jetzt `undo-2`; `history` gehört den Versionen
  - E2E `tests/user/versions.spec.ts`

**D6 – Vorlagen**
- Tab, Editor, „Als Vorlage speichern“
- E2E: Vorlage aus einer Unterseite, ändern, neue Unterseite daraus; die alte bleibt, wie sie war
- Umgesetzt:
  - `src/components/templates/`: Tab `CollectionTemplates`, Editor `TemplateEditor` unter `/collections/<id>/templates/<id>`, Dialoge. Was er mit dem Seiteneditor teilt (Aufbau, „Zum Feld“, Vorschau, Prüfung der Blocks), liegt jetzt in eigenen Dateien neben diesem
  - Die Vorschau zeigt bei einem Eigenschaft-Block den Namen der Eigenschaft: `ResolveContext.properties.values` ist bei Vorlagen `null`
  - „Speichern“ prüft nur, was das API ablehnen würde, z. B. eine halbe URL, und führt zum Feld. Dasselbe gilt für „Duplizieren“ im Editor und „Als Vorlage speichern“
  - Umbenennen und Duplizieren schicken die Blocks mit; dafür lädt das Dashboard sie vorher frisch. Umbenennen im Editor speichert offene Änderungen nicht mit, Duplizieren kopiert, was auf dem Bildschirm steht („Projekt (Kopie)“)
  - Vorlagen haben keine `revision`: Speichern zwei Tabs dieselbe Vorlage, gilt das letzte Speichern
  - „Verlassen“ verwirft die Änderungen. Eine Sicherung im Browser wie bei Pages gibt es nicht
  - E2E `tests/user/templates.spec.ts`

**Nach dem Code-Review**
- Verwerfen und Wiederherstellen prüfen die `revision`. Zurücknehmen nicht: Es muss auch aus der Tabelle gehen, die keinen Entwurf kennt. Kommt mit der Antwort ein fremder Entwurf, meldet der Editor den Konflikt
- Geht die Antwort auf Veröffentlichen, Zurücknehmen, Verwerfen oder Wiederherstellen verloren, ist das kein Konflikt mehr; es bleibt der Entwurf, den der Editor zeigt
- Mehrere Bilder auf einmal behalten ihre Reihenfolge, egal welches zuerst fertig ist (`test/image-placeholders.test.ts`)
- Ersetzt etwas den Entwurf, verschwinden offene „Rückgängig“ mit ihm
- Auch eine Vorlage und die Einstellungen einer Collection öffnen sich nur mit einer frischen Antwort, nie mit dem alten Stand aus dem Cache; einmal offen, bleiben sie es
- Lässt sich „Collection anlegen“ nicht laden, sagt das ein Toast mit „Erneut versuchen“; die Seite dahinter bleibt
- E2E `tests/user/editor-safety.spec.ts` und `tests/user/dashboard-safety.spec.ts`

### E2E (`E`)

**E1 – Ablauf der Phase**
- Nur über die Oberflächen: Multiton anlegen → Vorlage → Unterseite daraus → Blocks bearbeiten und ziehen → Bild in den Text → Vorschau → veröffentlichen → auf der Website sehen → ändern und veröffentlichen → erste Version wiederherstellen → veröffentlichen → Website zeigt wieder den ersten Stand
- Editor, Vorschau, Versionen und Vorlagen in vier Geräten und beiden Themes (`onEveryDevice`)
- Umgesetzt:
  - E2E `tests/user/page-editor-flow.spec.ts`; das API räumt nur am Ende auf. Verglichen werden Überschriften, Absätze und Bilder in ihrer Reihenfolge, in der Vorschau und auf der Website, auf Deutsch und Englisch
  - Dazu geprüft: Ohne „Speichern“ steht nach dem Neuladen alles da, die Website bleibt nach dem Wiederherstellen bis zum Veröffentlichen, wie sie war, und die Vorlage ändert sich durch nichts davon

## Reihenfolge

```
S1 ─▶ D1 ─────────────┐
A1 ───────────────────┼─▶ D3 ─┐
X1 ─▶ D2 ─────────────┘       ├─▶ D4 ─▶ D5 ─▶ D6 ─▶ E1
P1 ─▶ P2 ─────────────────────┘         ▲
A2 ─────────────────────────────────────┘
```

| Slice | braucht |
| --- | --- |
| D1 | S1 |
| D2 | X1 |
| D3 | A1, D1 (Bilder erst fertig in den Text), D2 |
| D4 | P1, P2, D3 (und damit `GET /uploads` aus A1) |
| D5 | A2, D4 |
| D6 | D4 |
| E1 | alles |

X1, S1, P1 und A1 hängen nicht voneinander ab. Vorschlag für den Anfang: X1 und S1, weil beide auf dich warten; P1, P2, A1 und A2 laufen derweil.

## Fertig, wenn

- [ ] Eine Page lässt sich bearbeiten, ohne je zu speichern; nach Neuladen, geschlossenem Tab oder Netzausfall fehlt nichts
- [ ] Autosave verändert keinen Text, der gerade geschrieben wird, und überschreibt keinen anderen Tab
- [ ] Die Vorschau zeigt jede Änderung sofort und in allen vier Geräten dasselbe wie die Website im Draft-Modus
- [ ] Blocks lassen sich mit Maus, Finger und Tastatur sortieren und in Spalten hinein und heraus bewegen
- [ ] Bilder kommen per Drag-and-drop, Paste und Auswahl in den Markdown-Text
- [ ] Eine alte Version lässt sich ansehen und wiederherstellen; die Website ändert sich erst mit dem Veröffentlichen, ihre Adresse gar nicht
- [ ] Vorlagen entstehen, ändern sich und verschwinden im Dashboard; Unterseiten daraus sind unabhängig
- [ ] Das HTML der Website ist nach P1 dasselbe wie vorher
- [ ] `pnpm check` und `pnpm e2e` sind grün, in vier Geräten, beiden Themes und beiden Sprachen
- [ ] Jeder Slice wurde geprüft und auf `develop` committet; ein PR von `develop` nach `main` ist offen

## Von dir benötigt

- [x] **Vor D1:** S1 einmal auf deinem iPhone ausprobieren
- [x] **Vor D2:** Freigabe der Designs aus X1

Nicht nötig in dieser Phase: Zugänge, Accounts oder DNS.
