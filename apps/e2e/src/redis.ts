import { connect } from "node:net";
import { REDIS_URL } from "./environment.ts";

/** One command to the e2e Redis in its wire format, without a client library. */
async function command(...args: string[]): Promise<string> {
  const { hostname, port } = new URL(REDIS_URL);
  const parts = args.map((arg) => `$${Buffer.byteLength(arg)}\r\n${arg}\r\n`).join("");
  return new Promise((resolve, reject) => {
    const socket = connect(Number(port), hostname, () =>
      socket.write(`*${args.length}\r\n${parts}`),
    );
    socket.once("data", (reply) => {
      socket.end();
      resolve(reply.toString());
    });
    socket.once("error", reject);
  });
}

/**
 * The API sends the same person at most one link a minute. Tests that ask for several in a row
 * skip the wait, as a person would after a minute, by dropping the counter.
 */
export async function skipMailSpacing(userId: string): Promise<void> {
  await command("UNLINK", `mail-recipient-limit:${userId}:spacing`);
}
