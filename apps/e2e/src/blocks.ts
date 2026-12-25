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
