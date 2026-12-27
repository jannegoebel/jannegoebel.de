/** The two axes of the resume, without Astro: where each station's bar lies. */
import type { PublicResume } from "./api/public/types.gen.ts";

export type Station = PublicResume["entries"][number];

/** One number per layout: `base` is the upright axis of a phone, the others lie from there on. */
export type PerLayout = { base: number; md: number; xl: number };

export type Bar = {
  station: Station;
  /** Bars that would cover each other get lanes of their own, 0 next to the axis. */
  lane: PerLayout;
  /** Where it begins and how long it is, in percent of the axis. */
  start: number;
  size: number;
};

export type Axis = {
  /** Newest first, as the API lists them; the first is selected. */
  stations: Station[];
  /** Oldest first, as they lie on the axis. */
  bars: Bar[];
  /** At least one: an axis without stations keeps its place. */
  lanes: PerLayout;
};

/**
 * The shortest a bar is drawn, 1.5rem, as a part of the axis where it is shortest in each layout:
 * 600px on a phone, 750px from md and 1264px from xl on. Lanes count on it, or a short station
 * would cover the next; more than is drawn would part stations that do not touch.
 */
const SHORTEST: PerLayout = { base: 0.04, md: 0.032, xl: 0.019 };

/** Months since year 0, so they can be subtracted. */
const monthOf = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

const percent = (part: number, whole: number) => Math.round((part / whole) * 10_000) / 100;

type Span = { from: number; to: number };

/** The lane of each span, in their order: the first that is free where the span is drawn. */
function lanesOf(spans: Span[], end: number, shortest: number): number[] {
  /** Where each lane is free again. */
  const until: number[] = [];
  return spans.map(({ from, to }) => {
    // Like its bar, a short one at the edge is pushed in.
    const drawnFrom = Math.min(from, end - shortest);
    const free = until.findIndex((each) => each <= drawnFrom);
    const lane = free === -1 ? until.length : free;
    until[lane] = Math.max(to, drawnFrom + shortest);
    return lane;
  });
}

function axisOf(stations: Station[], first: number, end: number): Axis {
  const length = end - first;
  const spans = stations
    .map((station) => {
      // Months count as a whole, the last one too. What lies ahead ends at the edge.
      const from = Math.min(monthOf(station.start), end);
      const to = station.end === null ? end : Math.min(monthOf(station.end) + 1, end);
      return { station, from, to };
    })
    .sort((a, b) => a.from - b.from || a.to - b.to);
  const perLayout = (value: (shortest: number) => number): PerLayout => ({
    base: value(length * SHORTEST.base),
    md: value(length * SHORTEST.md),
    xl: value(length * SHORTEST.xl),
  });
  return {
    stations,
    bars: spans.map(({ station, from, to }, index) => ({
      station,
      lane: perLayout((shortest) => lanesOf(spans, end, shortest)[index]!),
      start: percent(from - first, length),
      size: percent(to - from, length),
    })),
    lanes: perLayout((shortest) => Math.max(0, ...lanesOf(spans, end, shortest)) + 1),
  };
}

/**
 * Work with education, and hobbies, on the same scale: from January of the first year through the
 * current month (`2026-12`).
 */
export function resumeAxes(stations: Station[], month: string): { work: Axis; hobbies: Axis } {
  const end = monthOf(month) + 1;
  const years = [month, ...stations.map(({ start }) => start)].map((each) => each.slice(0, 4));
  const first = Math.min(...years.map(Number)) * 12;
  const hobbies = stations.filter(({ kind }) => kind === "hobby");
  const work = stations.filter(({ kind }) => kind !== "hobby");
  return { work: axisOf(work, first, end), hobbies: axisOf(hobbies, first, end) };
}

const shownMonth = (month: string) => `${month.slice(5, 7)}.${month.slice(0, 4)}`;

/** `01.2023 – heute`, `09.2018 – 07.2021`, or one month alone. */
export function periodOf({ start, end }: Pick<Station, "start" | "end">, today: string): string {
  if (start === end) return shownMonth(start);
  return `${shownMonth(start)} – ${end === null ? today : shownMonth(end)}`;
}
