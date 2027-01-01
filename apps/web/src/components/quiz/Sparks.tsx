import { useEffect, useRef } from "react";
import { createRain, letRain, sparksIn } from "../../lib/quiz-rain.ts";

/** A tab that was in the background hands out one huge step on its way back. */
const LONGEST_STEP = 0.05;
/** In pixels: nobody sees one around a smaller spark, and there are thousands of them. */
const HALO_FROM = 4.5;
/** How fast the rain gets as dense as it should be. */
const RAMP = 0.9;

/** The sparks of v2 behind the quiz, from a drizzle (0.2) to a downpour (1). Never with reduced motion. */
export function Sparks({ intensity }: { intensity: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d");
    if (!context || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rain = createRain(Math.random);
    let now = 0;
    let last: number | null = null;
    let frame = 0;

    const paint = (time: number) => {
      frame = requestAnimationFrame(paint);
      const seconds = Math.min((time - (last ?? time)) / 1000, LONGEST_STEP);
      last = time;
      now += (intensity - now) * Math.min(seconds * RAMP, 1);

      const { clientWidth: width, clientHeight: height } = element;
      const ratio = Math.min(devicePixelRatio, 2);
      // Setting its size also clears it.
      element.width = width * ratio;
      element.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, (width * ratio) / 2, (height * ratio) / 2);

      const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
      letRain(rain, theme, seconds, now, { width, height });
      // Sparks glow on a dark page; on a light one that would bleach them away.
      context.globalCompositeOperation = theme === "dark" ? "lighter" : "source-over";
      for (const { x, y, size, color, alpha } of sparksIn(rain, theme)) {
        context.fillStyle = `rgb(${color.join(" ")})`;
        const dot = (radius: number, opacity: number) => {
          context.globalAlpha = opacity;
          context.beginPath();
          context.arc(x, -y, radius, 0, Math.PI * 2);
          context.fill();
        };
        // A bright core, and around the large ones a soft halo.
        dot(size / 3.5, alpha);
        if (size > HALO_FROM) dot(size / 2, alpha * 0.35);
      }
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [intensity]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-sparks={intensity}
      className="pointer-events-none absolute inset-0 size-full motion-reduce:hidden"
    />
  );
}
