# @jg/config

Gemeinsame TypeScript-Konfiguration. Ein Workspace erweitert sie in seiner `tsconfig.json`:

| Datei                 | Für                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `tsconfig/node.json`  | `apps/api`, `apps/e2e`, Packages und Tools: Node-ESM, ausgeführt über `@oxc-node/core` bzw. Node's Type Stripping |
| `tsconfig/react.json` | `apps/dashboard`, `apps/web`: gebündelt von Vite bzw. Astro                                                       |

```json
{ "extends": "@jg/config/tsconfig/node.json", "include": ["src", "test"] }
```

oxlint und oxfmt sind nicht hier, sondern an der Wurzel konfiguriert (`.oxlintrc.json`, `.oxfmtrc.json`) und laufen in einem Durchgang über das ganze Repo.
