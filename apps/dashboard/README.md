# dashboard

Das private Dashboard von jannegoebel.de: Vite 8, React 19 mit React Compiler, TypeScript 7. Konzept und Plan stehen in [`docs/`](../../docs/), das Aussehen im [Dashboard-Design-System](https://claude.ai/artifact/JNRn641uWYhoFGWm8jJQmS).

Der Dev-Server läuft auf http://127.0.0.1:5110, auf demselben Host wie das API, damit dessen Session-Cookie ab Phase 1 funktioniert. Suchmaschinen sind ausgesperrt (`robots.txt` und `noindex`).

## Theme

`src/index.css` enthält die Werte aus dem Design-System (`tokens.css`) für Hell und Dunkel, die Breakpoints `sm` 740px, `md` 1150px und `4xl` 2560px (ab dort wächst alles in rem um 25 %) und die Schriftstile als `type-*`-Utilities. Komponenten kommen über `pnpm exec shadcn add <name>` nach `src/components/_shadcn` (Base UI, Stil lyra) und werden nicht von Hand formatiert. Orange als Text ist immer `text-primary-ink`, nie `text-primary`.

Das Theme (System, Hell, Dunkel) gilt pro Browser; ein Inline-Script in `index.html` setzt `.dark` vor dem ersten Zeichnen.

## Routen und Daten

Routen sind Dateien unter `src/routes/` (TanStack Router). Das Vite-Plugin erzeugt daraus `src/routeTree.gen.ts`, das committet wird, damit die Typprüfung ohne vorherigen Build läuft. Fehler und unbekannte Adressen fängt die Root-Route ab.

TanStack Query wiederholt fehlgeschlagene Lesezugriffe höchstens zweimal, nie nach einem 4xx; Schreibzugriffe werden nie wiederholt.

## Sprachen

Deutsch und Englisch über i18next, ein Namespace pro Bereich unter `src/locales/<sprache>/` (`common`, `errors`). Die Sprache kommt aus dem Browser, Fallback ist Deutsch; eine Wahl im Dashboard wird pro Browser gespeichert. Fehlt ein Key in einer Sprache oder ist ein Key in `t()` unbekannt, scheitert die Typprüfung. API-Fehlercodes zeigt `useTranslateError()` an, außerhalb von Komponenten `translateError()`.

## Skripte

Aufruf aus dem Repo mit `pnpm --filter dashboard <skript>`.

| Skript                   | Was es tut                                   |
| ------------------------ | -------------------------------------------- |
| `dev`                    | Vite-Dev-Server                              |
| `build`                  | Typprüfung und Produktions-Build nach `dist` |
| `preview`                | Liefert den Build auf demselben Port aus     |
| `check:types`            | Typprüfung von `src` und `vite.config.ts`    |
| `lint`                   | oxlint mit der Konfiguration an der Wurzel   |
| `format`, `format:check` | oxfmt, schreibend oder prüfend               |
| `check`                  | Typen, Lint und Format                       |
