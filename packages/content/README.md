# @jg/content

Was API, Dashboard und Website über Inhalte gleich wissen müssen: `Localized<T>`, die Prüfung vor dem Veröffentlichen, Slugs, die Modul-Tabs und die Schemas von Metadaten, Eigenschaften und Listen-Einstellungen. Abhängig nur von zod, ohne React und ohne Astro. Die Markdown-Pipeline kommt in P2 dazu, die Blocks liegen in `@jg/blocks`. Siehe [Phase 3](../../docs/phases/3-collections-pages.md).

| Modul              | Inhalt                                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localized.ts`     | `LANGUAGES`, `Localized<T>`, `localized(schema, { required })`, `localizedText(max)`, `requiredText(schema)`, `both(value)`                                                  |
| `completeness.ts`  | `missingFields(schema, value)`: fehlende Übersetzungen und leere Pflichtfelder mit Pfad, Sprache und Grund; `formatPath` → `blocks.3.alt.en`                                 |
| `slug.ts`          | `SlugSchema`, `DraftSlugSchema`, `slugify("Über mich")` → `ueber-mich`, `slugConflict(slug, language)` gegen Modul-Tabs und reservierte Pfade                                |
| `modules.ts`       | `MODULES`: Slug pro Sprache und Platz (`fixed`, `sortable`, `footer`, `hidden`) von Home, Jannegram, Lebenslauf, Kontakt, Quiz und den Rechtstexten; `modulePath(key, lang)` |
| `page.ts`          | `SubpageMetaSchema`, `SingletonMetaSchema`, `metaUploads`                                                                                                                    |
| `properties.ts`    | `PropertyDefinitionSchema` (7 Typen, Optionen mit Signalfarbe), `propertyValuesSchema(definitions)`, `pruneValues`, `propertyUploads`                                        |
| `list-settings.ts` | `ListSettingsSchema`, `DEFAULT_LIST_SETTINGS`, `listSettingsProblems`, `pruneListSettings`                                                                                   |
| `ids.ts`           | `UploadIdSchema`, `LocalIdSchema`, `CollectionKeySchema`, `DaySchema`                                                                                                        |

## Entwurf und Veröffentlichen

Die Schemas beschreiben einen **Entwurf**: Texte dürfen leer sein, damit man speichern kann, bevor alles fertig ist. Was zum Veröffentlichen fehlt, sagt `missingFields`:

- Ein `localized`-Feld ist fertig, wenn beide Sprachen gefüllt sind; ein optionales auch, wenn beide leer sind.
- `required: true` bzw. `requiredText` verlangen einen Wert. Ein lokalisiertes Pflichtfeld meldet dann beide Sprachen.

`missingFields` erkennt die Felder über ein eigenes zod-Registry. `.optional()` und `.nullable()` um ein Feld behalten es; `.meta()` direkt am Feld macht eine Kopie ohne Eintrag. OpenAPI-Ids gehören deshalb an die umgebenden Objekte.
