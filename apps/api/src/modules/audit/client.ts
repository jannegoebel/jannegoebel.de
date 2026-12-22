import type { FastifyRequest } from "fastify";
import { isIPv4, isIPv6 } from "node:net";

/*
 * What the audit log keeps of a client: which kind of device, and from which network. Both come
 * from the client, so only known names are stored, never the text it sent.
 */

// The order matters: Edge and Opera also call themselves Chrome, and Chrome calls itself Safari.
const BROWSER_PATTERNS = {
  Edge: /\bEdg(e|A|iOS)?\//,
  Opera: /\bOPR\//,
  Firefox: /\b(Firefox|FxiOS)\//,
  Chrome: /\b(Chrome|CriOS)\//,
  Safari: /\bSafari\//,
} as const;

// iPhones also say "like Mac OS X", and Android says "Linux".
const SYSTEM_PATTERNS = {
  iOS: /\b(iPhone|iPad|iPod)\b/,
  Android: /\bAndroid\b/,
  Windows: /\bWindows\b/,
  macOS: /\bMac OS X\b/,
  Linux: /\bLinux\b/,
} as const;

export type Browser = keyof typeof BROWSER_PATTERNS;
export type System = keyof typeof SYSTEM_PATTERNS;
export const BROWSERS = Object.keys(BROWSER_PATTERNS) as [Browser, ...Browser[]];
export const SYSTEMS = Object.keys(SYSTEM_PATTERNS) as [System, ...System[]];

function firstMatch<Name extends string>(patterns: Record<Name, RegExp>, text: string) {
  const names = Object.keys(patterns) as Name[];
  return names.find((name) => patterns[name].test(text)) ?? null;
}

/** Browser and system from a `User-Agent`. An iPad looks like a Mac, as Apple intends. */
export function describeDevice(userAgent = "") {
  return {
    browser: firstMatch(BROWSER_PATTERNS, userAgent),
    system: firstMatch(SYSTEM_PATTERNS, userAgent),
  };
}

/** The eight groups of an IPv6 address, with `::` written out. */
function groupsOf(address: string): string[] {
  // The URL parser brings every spelling into the same short form.
  const [head = "", tail] = new URL(`http://[${address}]`).hostname.slice(1, -1).split("::");
  const before = head ? head.split(":") : [];
  const after = tail ? tail.split(":") : [];
  return [...before, ...Array<string>(8 - before.length - after.length).fill("0"), ...after];
}

/**
 * The network an address belongs to: /24 for IPv4, /48 for IPv6. That is enough to recognise the
 * own provider, but does not point to one connection.
 */
export function shortenAddress(address: string): string | null {
  if (isIPv4(address)) return `${address.split(".").slice(0, 3).join(".")}.0/24`;
  // `fe80::1%en0`: the interface is of no interest, and URLs do not allow it.
  const [bare = ""] = address.split("%");
  if (!isIPv6(bare)) return null;

  const groups = groupsOf(bare);
  if (groups.slice(0, 5).every((group) => group === "0") && groups[5] === "ffff") {
    // IPv4 in IPv6 clothing, as a server listening on both sees it.
    const [high, low] = groups.slice(6).map((group) => Number.parseInt(group, 16)) as [
      number,
      number,
    ];
    return `${high >> 8}.${high & 255}.${low >> 8}.0/24`;
  }
  return `${new URL(`http://[${groups.slice(0, 3).join(":")}::]`).hostname.slice(1, -1)}/48`;
}

/** Who sent a request, as the audit log records it. */
export function clientOf(request: FastifyRequest) {
  return { ip: request.ip, userAgent: request.headers["user-agent"] };
}
