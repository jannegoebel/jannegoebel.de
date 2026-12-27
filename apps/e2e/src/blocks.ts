import { expect, type Locator, type Page } from "@playwright/test";

// The block list of the page editor: rows by their name, e.g. "Markdown, Block 1".

/** A block with its row, and its form while it is open. */
export const block = (page: Page, name: string): Locator =>
  page.getByRole("group", { name, exact: true });

/** Opens a block's form, if it is not open. */
export async function openBlock(page: Page, name: string): Promise<Locator> {
  const row = page.getByRole("button", { name, exact: true });
  if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  return block(page, name);
}

/** Chooses from the menu of a row. */
export async function blockAction(page: Page, name: string, action: string): Promise<void> {
  await page.getByRole("button", { name: `Aktionen für ${name}`, exact: true }).click();
  const menu = page.getByRole("menu", { name: `Aktionen für ${name}`, exact: true });
  await menu.getByRole("menuitem", { name: action, exact: true }).click();
  // Closed for good: while it fades out, its items would answer for the next menu's too.
  await expect(menu).toBeHidden();
}

/** Adds a block to the page with "Block" (+). */
export async function addBlock(page: Page, type: string): Promise<void> {
  await page.getByRole("button", { name: "Block", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Block", exact: true });
  await menu.getByRole("menuitem", { name: type, exact: true }).click();
  await expect(menu).toBeHidden();
}

/** The grip that moves a block. */
export const grip = (page: Page, name: string): Locator =>
  page.getByRole("button", { name: `${name} verschieben`, exact: true });

/** Picks a block up with the keyboard, ready for the arrows. */
export async function pickUp(page: Page, name: string): Promise<void> {
  await grip(page, name).focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(`${name} aufgenommen.`)).toBeAttached();
  // dnd-kit listens for the arrows in a timer it sets on the pickup. This one runs after it.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
}

/** Picks a block up with the mouse and holds it over a target, `share` of its height from the top. */
export async function holdBlock(page: Page, name: string, over: Locator, share: number) {
  const from = (await grip(page, name).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 + 10);
  // Open forms close now, so the target is measured after that.
  await expect(page.locator('[aria-expanded="true"][aria-describedby$="-summary"]')).toHaveCount(0);
  const to = (await over.boundingBox())!;
  const y = to.y + to.height * share;
  await page.mouse.move(to.x + 60, y, { steps: 8 });
  // The row stays at the pointer, also when a form above it has closed.
  const middle = async () => {
    const row = (await page.locator('[data-slot="dragged-row"]').boundingBox())!;
    return Math.abs(row.y + row.height / 2 - y);
  };
  await expect.poll(middle).toBeLessThan(4);
}

/** Drops what `holdBlock` holds; the page takes clicks again after it. */
export async function dropBlock(page: Page): Promise<void> {
  await page.mouse.up();
  // dnd-kit swallows clicks until a timer of 50 ms it sets on the drop. This one runs after it.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
}
