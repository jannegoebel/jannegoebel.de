# @jg/tokens

Die Design-Tokens der Website als CSS. Quelle ist `src/website.tokens.json`, eine unveränderte Kopie der `tokens.json` aus dem Design-System [jannegoebel.de website](https://claude.ai/artifact/GiLoarf6ZyK6rQc3SRc1cX) (Stand 20.12.2026).

| Datei             | Inhalt                                                                                                                                                                | Verwendet von                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `css/tokens.css`  | CSS-Variablen: Farben für Hell (`:root`) und Dunkel (`.dark`), Abstände, Radien, Breakpoints, Geräte, Dauern, Schrift-Stacks; ab `bp-4xl` die Root-Schriftgröße 125 % | Website, Blocks, Dashboard-Vorschau |
| `css/theme.css`   | Tailwind-4-Theme: `--color-*` auf die Variablen, Schrift, Breakpoints `sm` bis `4xl`, `rounded-code`; jeder Schriftstil als Utility `type-<name>`                     | Website, Blocks                     |
| `css/fonts.css`   | Fontsource-Imports von IBM Plex Mono (300, 400, 400 kursiv, 500, 700), selbst gehostet                                                                                | Website, Dashboard-Vorschau         |
| `css/base.css`    | Was auf jeder Seite der Website gilt, bevor eine Klasse greift: `dark`-Variante, `body`, Fokus-Outline, reduzierte Bewegung. Von Hand geschrieben, nicht erzeugt      | Website, Dashboard-Vorschau         |
| `css/signals.css` | Nur die sechs Signalfarben (`--signal-*`) mit ihrem Tailwind-Theme, ohne das übrige Theme der Website                                                                 | Dashboard                           |

```css
@import "tailwindcss";
@import "@jg/tokens/fonts.css";
@import "@jg/tokens/tokens.css";
@import "@jg/tokens/theme.css";
@import "@jg/tokens/base.css";
```

Ein Theme setzt nur die Werte, die sich ändern, und deklariert alle Aliase neu, damit sie auch unter einem tiefer gesetzten `.dark` richtig auflösen. Die Schriftstile sind Utilities (`type-hero`, `type-body` …) statt `--text-*`, damit Tailwinds eigene `text-*`-Skala unverändert bleibt.

## Tokens ändern

1. Die Tokens im Design-System ändern und dessen `tokens.json` nach `src/website.tokens.json` kopieren.
2. `pnpm --filter @jg/tokens build` erzeugt `css/` neu, bis auf `base.css`; die erzeugten Dateien werden committet.
3. `pnpm --filter @jg/tokens test` schlägt fehl, solange `css/` nicht zur JSON passt.
