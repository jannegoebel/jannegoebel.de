# Monorepo mit gemeinsamen React-Blocks

API, Dashboard und Website liegen in einem pnpm-Monorepo. Die Blocks (`packages/blocks`) bestehen aus Schema, Auflösung und Renderer; ihre Formulare liegen im Dashboard, dessen Komponenten sie brauchen. Die Renderer sind reine React-Komponenten und werden von der Website (Astro SSR) und von der Live-Vorschau des Dashboards gemeinsam genutzt. Die Vorschau rendert sie per React-Portal in ein iframe auf derselben Origin mit dem CSS der Website. So ist sie sofort aktuell (ohne Reload), das CSS ist isoliert, und Media-Queries wirken wie auf der Website.

Verworfen:
- **Getrennte Repos wie bei holzhacker:** Ein neuer Block-Typ hätte dann drei PRs bedeutet, und es gäbe CI, SBOM und Release dreifach.
- **Reine iframe-Vorschau der echten Website:** Sie braucht bei jeder Änderung einen Reload.

Damit Website und Vorschau dieselben Daten erhalten, lösen beide eine Page mit demselben Code aus `packages/blocks` auf: für die Website das API, für die Vorschau der Browser.
