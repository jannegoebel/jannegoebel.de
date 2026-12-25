import t from "tap";
import { dayOf } from "../../../src/modules/pages/day.ts";

t.test("a day is the one in Berlin, also around midnight and in summer", async (t) => {
  t.equal(dayOf(new Date("2026-12-24T23:16:00Z")), "2026-12-25", "00:16 in winter");
  t.equal(dayOf(new Date("2026-12-24T22:59:00Z")), "2026-12-24", "23:59 in winter");
  t.equal(dayOf(new Date("2026-07-01T22:30:00Z")), "2026-07-02", "00:30 in summer");
});
