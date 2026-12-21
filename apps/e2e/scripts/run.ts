// `pnpm e2e` at the root: starts fresh services, builds the apps, runs Playwright and removes the
// services again, also after a failure or Ctrl+C. Arguments go to Playwright:
// pnpm e2e --project iphone tests/website.spec.ts
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const root = join(import.meta.dirname, "../../..");
const compose = ["compose", "-f", "infrastructure/compose.e2e.yml"];

/** Runs a command at the root and returns its exit code. */
function run(command: string, args: string[]): number {
  const { status, error } = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (error) throw error;
  return status ?? 1;
}

const down = () => run("docker", [...compose, "down", "--volumes"]);

// Ctrl+C reaches the running command, too; this process stays to clean up.
process.on("SIGINT", () => {});

let exitCode = 1;
try {
  // Left over when an earlier run was killed: its data would not be fresh.
  down();
  exitCode =
    run("docker", [...compose, "up", "--detach", "--wait"]) ||
    run("pnpm", ["build"]) ||
    run("pnpm", ["--filter", "e2e", "exec", "playwright", "test", ...process.argv.slice(2)]);
} finally {
  down();
}
process.exit(exitCode);
