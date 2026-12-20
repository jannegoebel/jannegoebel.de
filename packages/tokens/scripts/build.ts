import { readFileSync, writeFileSync } from "node:fs";
import { generate, type DesignTokens } from "../src/generate.ts";

const root = new URL("../", import.meta.url);
const tokens = JSON.parse(
  readFileSync(new URL("src/website.tokens.json", root), "utf8"),
) as DesignTokens;

for (const [file, css] of Object.entries(generate(tokens))) {
  writeFileSync(new URL(`css/${file}`, root), css);
  console.info(`wrote css/${file}`);
}
