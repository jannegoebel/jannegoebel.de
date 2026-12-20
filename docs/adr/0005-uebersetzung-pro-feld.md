# Übersetzung pro Feld

Jede Page hat eine Block-Struktur. Jedes Textfeld ist `Localized<T>` (`{ de, en }`). Veröffentlichen ist erst möglich, wenn beide Sprachen vollständig sind. Weil es nur einen Autor gibt, sollen die Fassungen gleich sein und nicht auseinanderlaufen. Strukturänderungen (Bilder, Reihenfolge) wirken auf beide Sprachen, und ob die Übersetzung vollständig ist, lässt sich messen.

Verworfen: **eine eigene Block-Struktur pro Sprache**.

URLs: DE ohne Präfix, EN unter `/en`, Slugs pro Sprache, verknüpft über `hreflang`.
