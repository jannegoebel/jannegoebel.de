/**
 * The rain of sparks of v2, calculated without a canvas: pixels, with the origin in the middle and
 * y pointing up. It is never steady: a slow wind pushes the whole curtain sideways, and gusts send
 * denser showers through it.
 */
import { pick, type Random } from "@jg/content/quiz";

const MAX_PARTICLES = 3200;

/** Pairs are the values at intensity 0 and 1. */
type Range = readonly [number, number];

/** Sparks per second. */
const SPAWN_RATE: Range = [10, 95];
/** Fall speed as a fraction of the height per second. */
const FALL_SPEED: Range = [0.14, 0.3];
/** Share of sparks heavy enough to leave a streak behind them. */
const STREAK_SHARE: Range = [0.08, 0.32];
/** Chance that such a spark pops into smaller ones as it burns out. */
const CRACKLE_CHANCE: Range = [0, 0.4];
/** Seconds between gusts. */
const GUST_INTERVAL: Range = [7, 1.8];
/** Sideways push of the wind, in pixels per second squared. */
const WIND_STRENGTH: Range = [12, 46];
/** Gravity as a fraction of the height, so the fall reads the same anywhere. */
const GRAVITY = 0.22;
/** Trail particles per second, per streaking spark. */
const TRAIL_RATE = 52;

type Color = readonly [number, number, number];
type Style = {
  /** Keeps sparks readable on a light page. */
  alpha: number;
  colors: readonly Color[];
  /** The colour a spark cools down to. */
  ember: Color;
  trail: Color;
};

export type RainTheme = "light" | "dark";

const STYLES: Record<RainTheme, Style> = {
  dark: {
    alpha: 1,
    colors: [
      [255, 245, 219],
      [255, 209, 107],
      [255, 158, 41],
      [255, 107, 20],
    ],
    ember: [255, 61, 8],
    trail: [255, 173, 66],
  },
  light: {
    alpha: 1.35,
    colors: [
      [255, 148, 0],
      [245, 74, 0],
      [217, 61, 0],
      [179, 48, 0],
    ],
    ember: [133, 33, 0],
    trail: [245, 102, 0],
  },
};

type Particle = {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  size: number;
  age: number;
  lifetime: number;
  color: Color;
  alpha: number;
  drag: number;
  weight: number;
  /** How hard the wind pushes it. */
  sail: number;
  /** Sideways speed of its flutter, and where in that swing it is. */
  flutter: number;
  wobble: number;
  wobbleSpeed: number;
  /** Twinkles per second, 0 for a spark that burns steadily. */
  twinkle: number;
  /** Whether it leaves a streak, and how much of the next part is due. */
  streaks: boolean;
  trailDue: number;
  /** The smaller sparks it pops into. */
  crackle: number;
};

export type Rain = {
  random: Random;
  particles: Particle[];
  sparksDue: number;
  nextGust: number;
  gust: { age: number; length: number; strength: number; center: number; spread: number };
  time: number;
};

/** A spark as it is painted: `size` is its diameter, the colour has 0 to 255 per channel. */
export type Spark = { x: number; y: number; size: number; color: Color; alpha: number };

const lerp = ([from, to]: Range, ratio: number) => from + (to - from) * ratio;

export function createRain(random: Random): Rain {
  return {
    random,
    particles: [],
    sparksDue: 0,
    nextGust: 2,
    gust: { age: 0, length: 0, strength: 0, center: 0, spread: 0 },
    time: 0,
  };
}

function add(rain: Rain, particle: Omit<Particle, "age" | "trailDue">) {
  if (rain.particles.length < MAX_PARTICLES) {
    rain.particles.push({ ...particle, age: 0, trailDue: 0 });
  }
}

const between = ({ random }: Rain, from: number, to: number) => from + random() * (to - from);

function addSpark(
  rain: Rain,
  style: Style,
  intensity: number,
  { width, height, x }: { width: number; height: number; x: number },
) {
  const { random } = rain;
  const streaks = random() < lerp(STREAK_SHARE, intensity);
  const fall = height * lerp(FALL_SPEED, intensity);
  add(rain, {
    x: x * width,
    y: height / 2 + between(rain, 0, height * 0.12),
    speedX: between(rain, -25, 25),
    speedY: -fall * between(rain, 0.5, 1.4) * (streaks ? 1.5 : 1),
    size:
      (streaks ? between(rain, 6, 10) : between(rain, 2.2, 4.2)) * lerp([0.85, 1.15], intensity),
    lifetime: between(rain, 2.2, 5),
    color: pick(random, style.colors),
    alpha: streaks ? 1 : between(rain, 0.45, 0.85),
    // Enough drag to reach a slow terminal fall instead of plummeting.
    drag: between(rain, 0.5, 1.2),
    weight: between(rain, 0.3, 0.75),
    sail: between(rain, 0.5, 1.6),
    flutter: streaks ? between(rain, 5, 20) : between(rain, 14, 48),
    wobble: between(rain, 0, Math.PI * 2),
    wobbleSpeed: between(rain, 0.8, 2.6),
    twinkle: random() < 0.5 ? between(rain, 5, 14) : 0,
    streaks,
    crackle:
      streaks && random() < lerp(CRACKLE_CHANCE, intensity) ? Math.round(between(rain, 4, 10)) : 0,
  });
}

/** Along the path of this step: a fast spark would leave a dotted line otherwise. */
function addTrail(rain: Rain, style: Style, spark: Particle, x: number, y: number) {
  add(rain, {
    x,
    y,
    speedX: between(rain, -12, 12),
    speedY: spark.speedY * 0.12 + between(rain, -10, 10),
    size: spark.size * between(rain, 0.25, 0.45),
    lifetime: between(rain, 0.1, 0.26),
    color: style.trail,
    alpha: between(rain, 0.4, 0.8),
    drag: 2.2,
    weight: 0.2,
    sail: 0.3,
    flutter: 0,
    wobble: 0,
    wobbleSpeed: 0,
    twinkle: 0,
    streaks: false,
    crackle: 0,
  });
}

function pop(rain: Rain, style: Style, spark: Particle) {
  for (let index = 0; index < spark.crackle; index++) {
    const angle = between(rain, 0, Math.PI * 2);
    const speed = between(rain, 20, 90);
    add(rain, {
      x: spark.x,
      y: spark.y,
      speedX: spark.speedX * 0.3 + Math.cos(angle) * speed,
      speedY: spark.speedY * 0.3 + Math.sin(angle) * speed,
      size: between(rain, 1.6, 3),
      lifetime: between(rain, 0.3, 0.8),
      color: style.colors[0]!,
      alpha: between(rain, 0.6, 1),
      drag: between(rain, 1.4, 2.6),
      weight: 0.9,
      sail: 0.6,
      flutter: between(rain, 10, 30),
      wobble: between(rain, 0, Math.PI * 2),
      wobbleSpeed: between(rain, 2, 5),
      twinkle: between(rain, 10, 20),
      streaks: false,
      crackle: 0,
    });
  }
}

/** How much denser the rain is right now; a gust swells and dies away again. */
function gustOf(rain: Rain, seconds: number, intensity: number): number {
  rain.nextGust -= seconds;
  if (rain.nextGust <= 0) {
    // It comes down over one stretch of the page, like a wave sweeping through.
    rain.gust = {
      age: 0,
      length: between(rain, 0.7, 2.2),
      strength: between(rain, 1.4, 3.4) * lerp([0.6, 1.3], intensity),
      center: between(rain, -0.42, 0.42),
      spread: between(rain, 0.12, 0.3),
    };
    rain.nextGust = lerp(GUST_INTERVAL, intensity) * between(rain, 0.6, 1.5);
  }
  const { gust } = rain;
  if (gust.age >= gust.length) return 1;
  gust.age += seconds;
  return 1 + (gust.strength - 1) * Math.sin(Math.min(gust.age / gust.length, 1) * Math.PI);
}

/** Moves the rain on by `seconds` over a page of `width` × `height` pixels. */
export function letRain(
  rain: Rain,
  theme: RainTheme,
  seconds: number,
  intensity: number,
  { width, height }: { width: number; height: number },
): void {
  const style = STYLES[theme];
  const floor = -height / 2 - 40;
  rain.time += seconds;

  const gust = gustOf(rain, seconds, intensity);
  // Two slow waves: the curtain leans one way and then the other.
  const wind =
    (Math.sin(rain.time * 0.37) * 0.65 + Math.sin(rain.time * 0.13 + 2) * 0.35) *
    lerp(WIND_STRENGTH, intensity);

  rain.sparksDue += lerp(SPAWN_RATE, intensity) * gust * seconds;
  for (; rain.sparksDue >= 1; rain.sparksDue--) {
    // Most of a gust lands inside of it, the rest keeps falling everywhere.
    const { center, spread } = rain.gust;
    const x =
      gust > 1.1 && rain.random() < 0.7
        ? center + between(rain, -1, 1) * spread
        : between(rain, -0.55, 0.55);
    addSpark(rain, style, intensity, { width, height, x });
  }

  // A copy, because trails and pops add to the rain meanwhile.
  const falling = [...rain.particles];
  for (const spark of falling) {
    spark.age += seconds;
    if (spark.age >= spark.lifetime) {
      pop(rain, style, spark);
      continue;
    }
    const { x, y } = spark;
    const drag = Math.max(1 - spark.drag * seconds, 0);
    spark.wobble += spark.wobbleSpeed * seconds;
    spark.speedX = spark.speedX * drag + wind * spark.sail * seconds;
    spark.speedY = spark.speedY * drag - height * GRAVITY * spark.weight * seconds;
    // A swing rather than a force, so it drifts like an ember and does not build up speed.
    spark.x += (spark.speedX + Math.sin(spark.wobble) * spark.flutter) * seconds;
    spark.y += spark.speedY * seconds;

    if (!spark.streaks) continue;
    spark.trailDue += TRAIL_RATE * seconds;
    const count = Math.floor(spark.trailDue);
    spark.trailDue -= count;
    for (let part = 1; part <= count; part++) {
      const ratio = part / count;
      addTrail(rain, style, spark, lerp([x, spark.x], ratio), lerp([y, spark.y], ratio));
    }
  }
  rain.particles = rain.particles.filter(({ age, lifetime, y }) => age < lifetime && y >= floor);
}

/** What is to be painted now: a spark snaps alight, burns out and cools down as it falls. */
export function sparksIn(rain: Rain, theme: RainTheme): Spark[] {
  const style = STYLES[theme];
  return rain.particles.map(({ x, y, size, age, lifetime, color, alpha, twinkle }) => {
    const progress = age / lifetime;
    const fade = progress < 0.08 ? progress / 0.08 : ((1 - progress) / 0.92) ** 0.65;
    const flicker = twinkle ? 0.4 + 0.6 * Math.abs(Math.sin(rain.time * twinkle + x)) : 1;
    const cool = (channel: 0 | 1 | 2) =>
      Math.round(lerp([color[channel], style.ember[channel]], progress / 2));
    return {
      x,
      y,
      size,
      color: [cool(0), cool(1), cool(2)],
      alpha: Math.min(fade * flicker * alpha * style.alpha, 1),
    };
  });
}
