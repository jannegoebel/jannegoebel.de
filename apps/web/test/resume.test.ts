import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Axis,
  type PerLayout,
  periodOf,
  resumeAxes,
  type Station,
} from "../src/lib/resume.ts";

const station = (
  id: string,
  start: string,
  end: string | null,
  kind: Station["kind"] = "profession",
): Station => ({
  id,
  kind,
  start,
  end,
  organization: { name: id, url: null },
  title: null,
  tags: [],
  logo: null,
});
const lanes = ({ bars }: Axis, layout: keyof PerLayout = "xl") =>
  bars.map(({ station: { id }, lane }) => `${id}:${lane[layout]}`);
const same = (lane: number) => ({ base: lane, md: lane, xl: lane });

test("bars begin and end with their months, from January of the first year until today", () => {
  const { work, hobbies } = resumeAxes(
    [
      station("job", "2023-01", null),
      station("student", "2021-10", "2023-12"),
      station("university", "2021-10", "2025-02", "education"),
      station("training", "2018-09", "2021-07"),
      station("school", "2015-09", "2018-07", "education"),
      station("sport", "2019-09", null, "hobby"),
      station("photos", "2016-05", "2020-06", "hobby"),
    ],
    "2026-12",
  );
  assert.deepEqual(
    work.stations.map(({ id }) => id),
    ["job", "student", "university", "training", "school"],
    "as listed: the first is selected",
  );
  assert.deepEqual(
    work.bars.map(({ station: { id }, start, size, lane }) => [id, start, size, lane]),
    [
      ["school", 5.56, 24.31, same(0)],
      ["training", 30.56, 24.31, same(0)],
      ["student", 56.25, 18.75, same(0)],
      ["university", 56.25, 28.47, same(1)],
      ["job", 66.67, 33.33, same(2)],
    ],
  );
  assert.deepEqual(work.lanes, same(3));
  assert.deepEqual(lanes(hobbies), ["photos:0", "sport:1"], "on the same scale");
  assert.equal(hobbies.bars[0]!.start, 11.11);
});

test("a lane is used again once it is free, and a month belongs to both of its stations", () => {
  const axis = (stations: Station[]) => resumeAxes(stations, "2025-12").work;
  assert.deepEqual(
    lanes(
      axis([
        station("a", "2020-01", "2021-12"),
        station("b", "2021-01", "2022-12"),
        station("c", "2022-01", "2023-12"),
      ]),
    ),
    ["a:0", "b:1", "c:0"],
  );
  assert.deepEqual(
    lanes(axis([station("a", "2020-01", "2022-06"), station("b", "2022-06", null)])),
    ["a:0", "b:1"],
  );
});

test("a short station keeps the place it is drawn with, no more", () => {
  // 20 years: a bar is drawn at least 9.6 months long on a phone, 4.6 on a wide screen.
  const { work } = resumeAxes(
    [
      station("first", "2006-01", "2006-01"),
      station("next", "2006-08", "2010-12"),
      station("close", "2011-01", "2011-01"),
      station("closer", "2011-03", "2025-02"),
      station("new", "2025-12", null),
    ],
    "2025-12",
  );
  assert.deepEqual(lanes(work), ["first:0", "next:0", "close:0", "closer:1", "new:0"]);
  assert.deepEqual(lanes(work, "base"), ["first:0", "next:1", "close:0", "closer:1", "new:0"]);
  assert.deepEqual(work.lanes, same(2));
});

test("a station that has just begun stays in the lane when the one before it does not touch", () => {
  const { hobbies } = resumeAxes(
    [
      station("new", "2026-11", null, "hobby"),
      station("before", "2024-12", "2025-09", "hobby"),
      station("school", "2000-02", "2013-04", "education"),
    ],
    "2026-12",
  );
  // On a phone both are drawn longer than they are, and would meet.
  assert.deepEqual(hobbies.lanes, { base: 2, md: 1, xl: 1 });
});

test("what lies ahead stays on the axis", () => {
  const { work } = resumeAxes(
    [station("ahead", "2027-03", null), station("running", "2026-01", "2028-05")],
    "2026-06",
  );
  assert.deepEqual(
    work.bars.map(({ station: { id }, start, size }) => [id, start, size]),
    [
      ["running", 0, 100],
      ["ahead", 100, 0],
    ],
  );
  const only = resumeAxes([station("ahead", "2027-03", "2027-04")], "2026-01").work;
  assert.deepEqual([only.bars[0]!.start, only.bars[0]!.size], [100, 0]);
});

test("an axis without stations keeps one lane", () => {
  const { work, hobbies } = resumeAxes([], "2026-01");
  assert.deepEqual(work, { stations: [], bars: [], lanes: same(1) });
  assert.deepEqual(hobbies, work);
});

test("a period has two months, today or one month", () => {
  assert.equal(periodOf({ start: "2023-01", end: null }, "heute"), "01.2023 – heute");
  assert.equal(periodOf({ start: "2018-09", end: "2021-07" }, "today"), "09.2018 – 07.2021");
  assert.equal(periodOf({ start: "2020-05", end: "2020-05" }, "heute"), "05.2020");
});
