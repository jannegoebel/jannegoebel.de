// Starts the built website: checks the environment first, because Astro itself starts without a
// variable and then answers every page with 500.
import { environmentProblems } from "./src/config/environment.ts";

const problems = environmentProblems(process.env);
if (problems.length > 0) {
  console.error(`Invalid environment, see environments/.env.example:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}

await import(new URL("./dist/server/entry.mjs", import.meta.url).href);
