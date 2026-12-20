# Collections als Singleton oder Multiton mit freien Pages

Eine Collection ist ein im Dashboard definierter Navigationseintrag, entweder **Singleton** (eine Page) oder **Multiton** (Übersicht plus Unterseiten). Pages sind frei aus Blocks zusammengestellt. Vorlagen sind Kopiervorlagen und keine gebundenen Layouts. Die Übersicht hat eine feste Struktur (Beschreibung und nicht entfernbare Liste). Damit Übersicht, Sitemap und SEO verlässliche Daten haben, bekommt jede Page Standard-Metadaten. Multiton-Collections können zusätzlich schlanke, typisierte **Eigenschaften** definieren.

Verworfen:
- **Feste Vorlagen mit gebundenen Blocks:** zu starr für einzelne Seiten.
- **Freie Übersichtsseite:** Die Liste wäre löschbar gewesen, und die Struktur ist ohnehin fest gewünscht.
- **Schema-first-Collections mit separatem Entry-Template:** zu abstrakt für den Bedarf.

Funktionen mit eigener Logik bleiben Module im Code.
