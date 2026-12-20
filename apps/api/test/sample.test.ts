import t from "tap";
import { add } from "../src/lib/sample.ts";

t.test("add", async (t) => {
  t.equal(add(1, 2), 3);
});
