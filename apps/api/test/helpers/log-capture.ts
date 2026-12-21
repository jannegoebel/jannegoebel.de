import { Writable } from "node:stream";
import { pino, type LoggerOptions } from "pino";

export type LogLine = Record<string, any>;

/** A JSON logger whose lines are collected for assertions; pass the app's options to redact. */
export function captureLogs(options: LoggerOptions = { level: "info" }) {
  const lines: LogLine[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()));
      callback();
    },
  });
  return { lines, logger: pino(options, stream) };
}
