import { setTimeout as sleep } from "node:timers/promises";

/** Waits until the condition holds; fails after the timeout. For work done in the background. */
export async function eventually(condition: () => boolean | Promise<boolean>, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error("The condition did not become true in time");
    await sleep(10);
  }
}
