// Builds the website and proves that no server variable ends up in the build. Every variable gets a
// value found nowhere else; it must not appear anywhere in dist, since one build runs in every
// environment. The client bundle must not even mention a variable's name.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { SECRET_VARIABLES, URL_VARIABLES } from "../src/config/environment.ts";

const VARIABLES = [...URL_VARIABLES, ...SECRET_VARIABLES];
// The key's canary has the key's shape: `jg_` and 43 characters.
const canary = (name: string) =>
  name === "API_KEY"
    ? `jg_${"canary".repeat(8).slice(0, 43)}`
    : `https://${name.toLowerCase().replaceAll("_", "-")}.canary.invalid`;
const values = Object.fromEntries(VARIABLES.map((name) => [name, canary(name)]));

const build = spawnSync("astro", ["build"], {
  stdio: "inherit",
  env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1", ...values },
});
// Not started at all, e.g. because the script runs outside of pnpm and does not find astro.
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const dist = join(import.meta.dirname, "../dist");
const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((entry) =>
  entry.isFile(),
);
const leaks = files.flatMap((entry) => {
  const path = join(entry.parentPath, entry.name);
  const content = readFileSync(path, "latin1");
  const isClient = relative(dist, path).startsWith(`client${sep}`);
  return VARIABLES.flatMap((name) => [
    ...(content.includes(canary(name)) ? [`${relative(dist, path)}: the value of ${name}`] : []),
    ...(isClient && content.includes(name) ? [`${relative(dist, path)}: the name ${name}`] : []),
  ]);
});
if (files.length === 0 || leaks.length > 0) {
  console.error(`Server variables in the build:\n  ${leaks.join("\n  ") || "dist is empty"}`);
  process.exit(1);
}
console.log(`No server variables in ${files.length} built files`);
