import t from "tap";
import { describeDevice, shortenAddress } from "../../../src/modules/audit/client.ts";

t.test("recognises browsers and systems", async (t) => {
  const webkit = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X)";
  const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
  const cases: [string | undefined, string | null, string | null][] = [
    [`${mac} ${webkit} Version/26.2 Safari/605.1.15`, "Safari", "macOS"],
    [`${mac} ${chrome} Safari/537.36`, "Chrome", "macOS"],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0",
      "Firefox",
      "macOS",
    ],
    [`${windows} ${chrome} Safari/537.36 Edg/143.0.0.0`, "Edge", "Windows"],
    [`${windows} ${chrome} Safari/537.36 OPR/125.0.0.0`, "Opera", "Windows"],
    [`${iphone} ${webkit} Version/26.2 Mobile/15E148 Safari/604.1`, "Safari", "iOS"],
    [`${iphone} ${webkit} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, "Chrome", "iOS"],
    [`${iphone} ${webkit} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`, "Firefox", "iOS"],
    [`Mozilla/5.0 (Linux; Android 10; K) ${chrome} Mobile Safari/537.36`, "Chrome", "Android"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0", "Firefox", "Linux"],
    ["curl/8.7.1", null, null],
    ["<script>alert(1)</script>", null, null],
    ["", null, null],
    [undefined, null, null],
  ];
  for (const [userAgent, browser, system] of cases) {
    t.same(describeDevice(userAgent), { browser, system }, userAgent ?? "none");
  }
});

t.test("shortens addresses to their network", async (t) => {
  const cases: [string, string | null][] = [
    ["203.0.113.77", "203.0.113.0/24"],
    ["127.0.0.1", "127.0.0.0/24"],
    ["2001:db8:4f2:a1b2:c3d4:e5f6:7:8", "2001:db8:4f2::/48"],
    ["2001:0DB8:04F2:0000:0000:0000:0000:0001", "2001:db8:4f2::/48"],
    ["2001:db8::1", "2001:db8::/48"],
    ["2001::1", "2001::/48"],
    ["2001:db8:4f2:1:2:3:4::", "2001:db8:4f2::/48"],
    ["::1", "::/48"],
    ["fe80::1%en0", "fe80::/48"],
    ["::ffff:203.0.113.77", "203.0.113.0/24"],
    ["::ffff:cb00:714d", "203.0.113.0/24"],
    ["unknown", null],
    ["", null],
  ];
  for (const [address, network] of cases) t.equal(shortenAddress(address), network, address);
});
