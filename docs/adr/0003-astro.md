# Astro als Web-Framework

Die Website nutzt Astro mit Node-Adapter (SSR) und React Islands. Sie besteht überwiegend aus Inhalt mit wenigen interaktiven Inseln (Globus, Quiz, Song-Karte). Astro liefert nicht-interaktive Blocks ohne JavaScript aus, rendert die gemeinsamen React-Blocks auf dem Server und hält den Public-API-Key auf dem Server.

Verworfen:
- **TanStack Start:** gleicher Router wie im Dashboard, aber jede Seite hydriert den ganzen React-Baum.
- **Next.js:** RSC- und Caching-Komplexität, schwerfälliger beim Self-Hosting.

Preis der Entscheidung: zwei Komponentenmodelle (`.astro` für das Seitengerüst, `.tsx` für Blocks und Islands).
