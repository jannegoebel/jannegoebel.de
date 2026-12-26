# @jg/blocks

Die Blocks der Seiten ([ADR 0002](../../docs/adr/0002-monorepo-gemeinsame-blocks.md)): jeder Typ in `src/<typ>/` mit `schema.ts` (gespeicherte Form, aufgelöste Form, `resolve`) und `render.tsx` (reine React-Komponente: kein Fetching, keine Astro-APIs). Dazu die ganze Page in `src/page/`: `resolve.ts` löst sie auf, `render.tsx` zeigt sie zwischen Navigation und Footer. Das API speichert und prüft die gespeicherte Form und löst sie für die Website auf; die Website rendert nur noch. Die Vorschau des Dashboards ([Phase 4](../../docs/phases/4-page-editor.md)) löst den Entwurf im Browser mit demselben Code auf und nutzt dieselben Renderer. Siehe [Phase 3](../../docs/phases/3-collections-pages.md).

| Export                  | Inhalt                                                                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@jg/blocks/schema`     | `BlockSchema`, `BlocksSchema`, `ResolvedBlockSchema` und die Schemas jedes Typs; `resolveBlocks`, `blocksUploads`, `blocksProperties`, `duplicateBlockIds` (ohne React)                                                              |
| `@jg/blocks/registry`   | `BLOCK_TYPES` (Label, Lucide-Icon, in Spalten erlaubt, nur in Multitons), `BLOCK_TYPE_ORDER`, `emptyBlock(type, id)`                                                                                                                 |
| `@jg/blocks/page`       | `resolvePageContent` (Titel, Kopf, Blocks und SEO einer Page in einer Sprache), `pageUploads`, `shownProperties` (ohne React)                                                                                                        |
| `@jg/blocks/render`     | `PageView` (Unterseite oder Singleton; mit `blockIds` trägt jeder Block seine Id als `data-block`), `Blocks` (die Blocks in der 80ch-Spalte), `PropertyValue`, `LinkButton`, `LegalView` (Impressum und Datenschutz mit Stand-Datum) |
| `@jg/blocks/carousel`   | `setUpCarousels(root)`: Buttons und Zähler der Karussells, für die Website und die Vorschau (ohne React)                                                                                                                             |
| `@jg/blocks/image`      | `Image`: ein Upload mit `srcset`, `sizes`, Platz und Farbe beim Laden; `IMAGE_SIZES` für die Breiten Text, breit und voll                                                                                                            |
| `@jg/blocks/button`     | Die Button-Klassen des Design-Systems (`BUTTON`, `BUTTON_ACCENT`, `BUTTON_ICON`, `LABEL`, `LABEL_SM`), auch für die Website                                                                                                          |
| `@jg/blocks/blocks.css` | `.jg-prose`: das Aussehen des HTML aus Markdown, das Tailwind-Klassen nicht erreichen                                                                                                                                                |

Die Styles sind Tailwind-Klassen aus dem Theme von `@jg/tokens`; die Website scannt dieses Paket deshalb mit (`@source` in `apps/web/src/styles/global.css`) und importiert `blocks.css` nach den Tokens.

## Typen

| Typ           | Gespeichert                                                                               | Fürs Veröffentlichen nötig    | Leer, also nicht gerendert                                                |
| ------------- | ----------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| `markdown`    | `source` (Markdown, lokalisiert)                                                          | Alt-Text jedes Bilds          | ohne Text                                                                 |
| `heading`     | `text`, `level` 2–4                                                                       | Text                          | –                                                                         |
| `image`       | `image` (Upload), `alt`, `caption`, `width`                                               | Bild und Alt-Text             | Upload unbekannt                                                          |
| `gallery`     | `layout` (`grid`, `carousel`), `items` mit Upload, Alt-Text, Bildunterschrift             | Alt-Text jedes Bilds          | ohne bekanntes Bild                                                       |
| `table`       | `rows` aus lokalisierten Zellen, erste Zeile ist der Kopf, alle Zeilen gleich lang        | –                             | leere Zeilen und Spalten fallen weg; nichts übrig                         |
| `link-button` | `label`, `url` (`https`, `http`, `mailto`, Pfad der Website), `style` (`plain`, `accent`) | Label und URL                 | –                                                                         |
| `property`    | `property` (Id einer Eigenschaft)                                                         | –                             | Eigenschaft weg, ohne Wert oder ein Bild; in einer Vorlage steht ihr Name |
| `columns`     | `columns`: 2 oder 3 Listen von Blocks ohne `columns`                                      | was die Blocks darin brauchen | alle Spalten leer; eine leere Spalte behält ihren Platz                   |
| `divider`     | `kind` (`line`, `space`), `size` (`s`, `m`, `l`)                                          | –                             | –                                                                         |

Jeder Block hat eine `id`, eindeutig in der Page (auch in Spalten). Markdown-Blocks nutzen sie als Präfix ihrer Fußnoten, Überschrift-Blocks und Markdown teilen sich die Anker (`ResolveContext.anchors`).
