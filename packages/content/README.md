# @jg/content

Was API, Dashboard und Website über Inhalte gleich wissen müssen: `Localized<T>`, die Prüfung vor dem Veröffentlichen, Slugs, die Modul-Tabs, die Schemas von Metadaten, Eigenschaften und Listen-Einstellungen und das Quiz. Abhängig von zod und unified (Markdown), ohne React und ohne Astro. Die Blocks liegen in `@jg/blocks`. Siehe [Phase 3](../../docs/phases/3-collections-pages.md).

| Modul              | Inhalt                                                                                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localized.ts`     | `LANGUAGES`, `Localized<T>`, `localized(schema, { required })`, `localizedText(max)`, `required(schema)`, `both(value)`                                                                                  |
| `completeness.ts`  | `missingFields(schema, value)`: fehlende Übersetzungen und leere Pflichtfelder mit Pfad, Sprache und Grund; `formatPath` → `blocks.3.alt.en`                                                             |
| `slug.ts`          | `SlugSchema`, `DraftSlugSchema`, `slugify("Über mich")` → `ueber-mich`, `slugConflict(slug, language)` gegen Modul-Tabs und reservierte Pfade                                                            |
| `modules.ts`       | `MODULES`: Slug pro Sprache und Platz (`fixed`, `sortable`, `footer`, `hidden`) von Home, Jannegram, Lebenslauf, Kontakt, Quiz und den Rechtstexten; `modulePath(key, lang)`, `moduleOf(slug, language)` |
| `page.ts`          | `SubpageMetaSchema`, `SingletonMetaSchema`, `metaUploads`                                                                                                                                                |
| `properties.ts`    | `PropertyDefinitionSchema` (7 Typen, Optionen mit Signalfarbe), `propertyValuesSchema(definitions)`, `pruneValues`, `propertyUploads`                                                                    |
| `list-settings.ts` | `ListSettingsSchema`, `DEFAULT_LIST_SETTINGS`, `listSettingsProblems`, `pruneListSettings`                                                                                                               |
| `markdown.ts`      | `renderMarkdown(source, options)` → sicheres HTML, `markdownImages`, `markdownUploads`, `localizedMarkdown()`                                                                                            |
| `legal.ts`         | `LegalContentSchema`, `missingLegalTexts(content)`: was einem Rechtstext zum Veröffentlichen fehlt, auch ein Bild, das er nicht zeigen darf                                                              |
| `anchors.ts`       | `createAnchors(language)`: eindeutige Ids für die Überschriften einer Page                                                                                                                               |
| `ids.ts`           | `UploadIdSchema`, `LocalIdSchema`, `CollectionKeySchema`, `DaySchema`                                                                                                                                    |
| `quiz/`            | Schema einer Frage, Import und Export, Runde, Spielablauf und Joker, siehe unten                                                                                                                         |

## Entwurf und Veröffentlichen

Die Schemas beschreiben einen **Entwurf**: Texte dürfen leer sein, damit man speichern kann, bevor alles fertig ist. Was zum Veröffentlichen fehlt, sagt `missingFields`:

- Ein `localized`-Feld ist fertig, wenn beide Sprachen gefüllt sind; ein optionales auch, wenn beide leer sind.
- `required: true` bzw. `required(schema)` verlangen einen Wert; `required` gehört um ein `.nullable()`, nicht hinein. Ein lokalisiertes Pflichtfeld meldet dann beide Sprachen.

`missingFields` erkennt die Felder über ein eigenes zod-Registry. `.optional()` und `.nullable()` um ein Feld behalten es; `.meta()` direkt am Feld macht eine Kopie ohne Eintrag. OpenAPI-Ids gehören deshalb an die umgebenden Objekte.

## Markdown

`renderMarkdown` läuft im API, wenn es eine Page auflöst, und in der Vorschau des Dashboards; die Website bekommt nur noch HTML.

1. remark mit GFM (Tabellen, Durchgestrichen, Aufgabenlisten, Autolinks, Fußnoten). Code steht nur zwischen Zäunen (` ``` `): Vier Leerzeichen am Anfang einer Zeile, wie sie beim Einfügen leicht hineingeraten, ändern nichts. Überschriften rücken eine Ebene tiefer: `#` wird `<h2>`, weil der Seitentitel das einzige H1 ist.
2. `rehype-sanitize` mit dem Schema von GitHub. Rohes HTML kommt gar nicht erst durch, Links nur mit `http`, `https`, `mailto` und relativen Pfaden, Bilder nur aus `upload:`.
3. Danach, also unverfälschbar: Bilder werden zu `<img>` mit `srcset`, `sizes`, `width`, `height` und der Farbe als Hintergrund; ein Upload, das `images` nicht kennt, und jedes fremde Bild fallen weg. Überschriften bekommen Anker über `anchors`, Links auf andere Hosts `target="_blank"` und `rel="noopener noreferrer"`, Tabellen eine Box mit `data-scroll-x`.

Mehrere Markdown-Blocks einer Page teilen sich `anchors` und bekommen je ein eigenes `idPrefix`, damit Fußnoten nicht dieselben Ids tragen. `localizedMarkdown()` markiert ein Feld so, dass `missingFields` zusätzlich Bilder ohne Alt-Text meldet (`image_alt`).

## Quiz

Zwei Eingänge, damit die Website kein zod lädt:

- **`@jg/content/quiz`** für Browser: Konstanten, `writeQuizCsv`, `writeQuizJson`, `QUIZ_EXAMPLE` und das Spiel
- **`@jg/content`** für das API: dazu `QuizQuestionSchema`, `quizQuestionKeys` und `readQuizFile`

Das Spiel ist ein Reducer ohne React: `drawRound(questions, random, avoid)` zieht 15 Fragen, `playQuiz(game, action)` führt durch `intro`, `question`, `locked`, `revealed` und `over`. Was in einem Zustand nicht geht, ändert nichts und gibt dasselbe Spiel zurück. Zufall kommt immer von außen: `Math.random` auf der Website, eine feste Folge in Tests. Alle Werte der Joker stehen in `quiz/constants.ts`.

`readQuizFile(bytes, existing)` erkennt CSV und JSON und prüft jede Zeile; `questionsToImport(rows, mode)` liefert, was beim Ergänzen oder Ersetzen übernommen wird. Eine Zeile nennt alle ihre Probleme mit Spalte und Grund, und die Zeilennummer ist die einer Tabellenkalkulation. Regeln: [Phase 5](../../docs/phases/5-modules.md#quiz-import-und-export).
