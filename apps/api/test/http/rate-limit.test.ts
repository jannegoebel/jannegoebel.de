import t from "tap";
import { limitKeyOf } from "../../src/http/rate-limit.ts";

t.test("counts IPv4 addresses one by one and IPv6 by network", async (t) => {
  t.equal(limitKeyOf("203.0.113.7"), "203.0.113.7");
  t.equal(limitKeyOf("2001:db8:1:2::1"), "2001:db8:1::/48");
  t.equal(limitKeyOf("2001:db8:1:ffff::9"), "2001:db8:1::/48");
  t.equal(limitKeyOf("not an address"), "not an address", "whatever Fastify passes on");
});
