// Writes the error codes of an OpenAPI document next to its generated client:
// node scripts/error-codes.ts <document.json> <output.ts>
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { collectErrorCodes, renderErrorCodes } from "../src/error-codes.ts";

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error("Usage: node scripts/error-codes.ts <document.json> <output.ts>");
  process.exit(1);
}

const codes = collectErrorCodes(JSON.parse(readFileSync(input, "utf8")));
writeFileSync(output, renderErrorCodes(codes, basename(input)));
console.log(`${codes.length} error codes → ${output}`);
