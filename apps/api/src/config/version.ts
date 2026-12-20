import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// The platform version lives in the repository's root package.json. The relative path is the same
// from `src/config` and `dist/config`.
const rootPackageJson = JSON.parse(
  readFileSync(new URL("../../../../package.json", import.meta.url), "utf8"),
) as { version: string };

/** The one version of API, dashboard and website, e.g. `2.1.0`. */
export const VERSION = rootPackageJson.version;

const COMMIT = /^[0-9a-f]{7,40}$/;

function gitHead(): string {
  return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

/**
 * The running commit: `GIT_COMMIT` from the image build, otherwise asked from git, otherwise
 * `null`, e.g. in a container without the repository.
 */
export function resolveCommit(gitCommit: string | undefined, git = gitHead): string | null {
  if (gitCommit) return gitCommit;
  try {
    const head = git().trim();
    return COMMIT.test(head) ? head : null;
  } catch {
    return null;
  }
}
