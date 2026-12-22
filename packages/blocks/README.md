# @jg/blocks

Die Blocks der Seiten als reine React-Komponenten: kein Fetching, keine Astro-APIs ([ADR 0002](../../docs/adr/0002-monorepo-gemeinsame-blocks.md)). Die Website rendert sie auf dem Server, die Vorschau des Dashboards (Phase 4) in ihrem iframe. Ihre Styles sind Tailwind-Klassen aus dem Theme von `@jg/tokens`; die Website scannt dieses Paket deshalb mit (`@source` in `apps/web/src/styles/global.css`).

| Export             | Inhalt                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `@jg/blocks/image` | `Image`: ein Upload mit `srcset`, `sizes`, Platz und Farbe beim Laden; `IMAGE_SIZES` für die Breiten Text, breit und voll |

Registry und die 9 Blocks kommen in Phase 3.
