import { expect, type Page } from "@playwright/test";

/**
 * Nothing may reach beyond the viewport sideways, on any device. Both shells scroll only their
 * content, so the document itself never overflows; the check therefore looks into every box. It
 * reports
 * - a document that scrolls although its shell fills the screen: the bars would scroll away,
 * - a document or box wider than its visible part, except boxes marked `data-scroll-x`, which
 *   scroll sideways on purpose, and text cut with an ellipsis,
 * - elements that start left of the viewport, where nobody can scroll to.
 *
 * Right after the window changed its size, a closing menu or the scaled preview needs a moment to
 * follow. So it looks again for a while; what really is too wide stays so.
 */
export async function expectNoHorizontalOverflow(
  page: Page,
  { timeout = 10_000 }: { timeout?: number } = {},
): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await expect
    .poll(() => overflows(page), {
      message: "nothing reaches beyond the viewport",
      timeout,
    })
    .toEqual([]);
}

const overflows = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const describe = (element: Element) =>
      [element.tagName.toLowerCase(), ...[...element.classList].slice(0, 3)].join(".");
    const found: string[] = [];

    const root = document.documentElement;
    const excess = root.scrollWidth - root.clientWidth;
    if (excess > 0) found.push(`document: ${excess}px too wide`);

    const shell = document.querySelector("main")?.parentElement;
    const below = root.scrollHeight - root.clientHeight;
    if (shell && getComputedStyle(shell).overflowY === "hidden" && below > 0) {
      found.push(`document: scrolls ${below}px, but only its content should`);
    }

    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
      if (!(element instanceof HTMLElement) || element.closest("[data-scroll-x]")) continue;
      const box = element.getBoundingClientRect();
      // Not rendered, or only for screen readers.
      if (box.width <= 1 || box.height <= 1) continue;
      if (box.left < -1) found.push(`${describe(element)}: starts at ${Math.round(box.left)}px`);

      const hidden = element.scrollWidth - element.clientWidth;
      const style = getComputedStyle(element);
      // Inline elements have no scroll box of their own.
      if (hidden <= 1 || style.display === "inline") continue;
      if (style.overflowX === "visible" || style.textOverflow === "ellipsis") continue;
      found.push(`${describe(element)}: ${hidden}px hidden`);
    }
    return found;
  });
