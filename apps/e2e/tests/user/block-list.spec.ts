import { expect, type Locator, type Page, test } from "@playwright/test";
import { block, blockAction, grip, openBlock, pickUp } from "../../src/blocks.ts";
import { uploadPhoto } from "../../src/dev-image.ts";
import { DEVICES } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";
import { markdownIn } from "../../src/markdown.ts";
import { expectNoHorizontalOverflow } from "../../src/overflow.ts";
import { saveScreenshot } from "../../src/screenshot.ts";

// The list of blocks: dragging between the page and columns, the keyboard, the menu of a row, and
// every form in a narrow editor. A collection of its own with blocks from the API.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (de: string, en = de) => ({ de, en });
const text = (id: string, de: string) => ({ id, type: "markdown", source: both(de) });

async function api(page: Page, method: "post" | "put", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

/** Runs with a subpage that holds the blocks, open in the editor; deletes it at the end. */
async function withBlocks(page: Page, blocks: object[], run: (pageId: string) => Promise<void>) {
  const stamp = Date.now().toString(36);
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(`Liste ${stamp}`),
    slug: both(`liste-${stamp}`),
  });
  try {
    await api(page, "put", `/collections/${collection.id}/properties`, {
      properties: [{ id: "url", name: both("Live"), type: "url" }],
    });
    const subpage = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: both("Personal v2"),
    });
    await api(page, "put", `/pages/${subpage.id}/draft`, {
      revision: subpage.revision,
      content: { ...subpage.draft, blocks },
    });
    await page.goto(`${DASHBOARD_URL}/collections/${collection.id}/pages/${subpage.id}`);
    await run(subpage.id);
  } finally {
    const pages = await page.request.get(`${API}/collections/${collection.id}/pages`);
    for (const { id } of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${collection.id}`, { headers: HEADERS });
  }
}

/** The blocks as the rows show them: `["Eins", ["Zwei", ""]]`, a column as its texts. */
const shown = (page: Page) =>
  page.evaluate(() => {
    const textOf = (row: Element) =>
      row.querySelector('[id$="-summary"]')?.textContent?.trim() ?? "";
    const rows = (list: Element | null) => [...(list?.children ?? [])];
    const list =
      document.querySelector('[role="group"][id="page-blocks-0"]')?.closest("ul") ?? null;
    return rows(list).map((row) => {
      const columns = [...row.querySelectorAll("section")];
      return columns.length > 0
        ? columns.map((column) => rows(column.querySelector("ul")).map(textOf).join(","))
        : textOf(row);
    });
  });

/** Picks a block up and holds it over a target, `share` of its height from the top. */
async function hold(page: Page, name: string, over: Locator, share: number) {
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

const COLUMNS = {
  id: "cols",
  type: "columns",
  columns: [[text("left", "Links")], []],
};

test("blocks move by mouse into a column, between columns and out again", async ({ page }) => {
  test.setTimeout(90_000);
  await withBlocks(
    page,
    [
      text("one", "Eins"),
      COLUMNS,
      text("two", "Zwei"),
      { ...COLUMNS, id: "more", columns: [[], []] },
    ],
    async () => {
      const start = ["Eins", ["Links", ""], "Zwei", ["", ""]];
      await expect.poll(() => shown(page)).toEqual(start);
      const columns = block(page, "Spalten, Block 2");
      const first = columns.getByRole("region", { name: "Spalte 1" });
      const second = columns.getByRole("region", { name: "Spalte 2" });

      // Into the empty column, with an open form in the way.
      const open = await openBlock(page, "Markdown, Block 1");
      await expect(open.getByRole("textbox", { name: "Inhalt" })).toBeVisible();
      await hold(page, "Markdown, Block 3", second, 0.7);
      await expect(second).toContainText("Hier ablegen");
      await saveScreenshot(page, "dashboard-blocks-drag-into");
      await page.mouse.up();
      await expect.poll(() => shown(page)).toEqual(["Eins", ["Links", "Zwei"], ["", ""]]);

      // To the front of the other column: a line shows the gap.
      const left = block(page, "Markdown, Block 1 in Spalte 1").first();
      await hold(page, "Markdown, Block 1 in Spalte 2", left, 0.2);
      await expect(first.locator('[data-slot="gap-line"]')).toHaveCount(1);
      await page.mouse.up();
      await expect.poll(() => shown(page)).toEqual(["Eins", ["Zwei,Links", ""], ["", ""]]);

      // Out, before the first block of the page; Escape leaves everything as it was.
      await hold(page, "Markdown, Block 2 in Spalte 1", block(page, "Markdown, Block 1"), 0.2);
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await expect.poll(() => shown(page)).toEqual(["Eins", ["Zwei,Links", ""], ["", ""]]);
      await hold(page, "Markdown, Block 2 in Spalte 1", block(page, "Markdown, Block 1"), 0.2);
      await saveScreenshot(page, "dashboard-blocks-drag-out");
      await page.mouse.up();
      await expect.poll(() => shown(page)).toEqual(["Links", "Eins", ["Zwei", ""], ["", ""]]);

      // Columns do not go into columns: they land beside them.
      await hold(page, "Spalten, Block 4", block(page, "Spalten, Block 3"), 0.3);
      await expect(
        block(page, "Spalten, Block 3").getByRole("region", { name: "Spalte 2" }),
      ).toHaveCSS("opacity", "0.4");
      await page.mouse.up();
      await expect.poll(() => shown(page)).toEqual(["Links", "Eins", ["", ""], ["Zwei", ""]]);
    },
  );
});

test("the keyboard sorts, the menu leads into columns and out, and what is open stays", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await withBlocks(page, [text("one", "Eins"), COLUMNS, text("two", "Zwei")], async (pageId) => {
    const status = page.getByRole("status");
    // Down past the columns and back up by one; never into them.
    await pickUp(page, "Markdown, Block 1");
    await page.keyboard.press("ArrowDown");
    await expect(status.getByText("Markdown, Block 1 auf Position 2 von 3.")).toBeAttached();
    await page.keyboard.press("ArrowDown");
    await expect(status.getByText("Markdown, Block 1 auf Position 3 von 3.")).toBeAttached();
    await page.keyboard.press("ArrowUp");
    await expect(status.getByText("Markdown, Block 1 auf Position 2 von 3.")).toBeAttached();
    await page.keyboard.press("Space");
    await expect.poll(() => shown(page)).toEqual([["Links", ""], "Eins", "Zwei"]);
    await expect(grip(page, "Markdown, Block 2")).toBeFocused();

    // The menu: into a column, at its end, and out again behind the columns.
    await blockAction(page, "Markdown, Block 3", "In Spalte 1 verschieben");
    await expect.poll(() => shown(page)).toEqual([["Links,Zwei", ""], "Eins"]);
    await expect(block(page, "Markdown, Block 2 in Spalte 1")).toBeFocused();
    await blockAction(page, "Markdown, Block 1 in Spalte 1", "In Spalte 2 verschieben");
    await expect.poll(() => shown(page)).toEqual([["Zwei", "Links"], "Eins"]);
    await blockAction(page, "Markdown, Block 1 in Spalte 1", "Aus den Spalten");
    await expect.poll(() => shown(page)).toEqual([["", "Links"], "Zwei", "Eins"]);

    // Within a column, too.
    await blockAction(page, "Markdown, Block 1 in Spalte 2", "Duplizieren");
    const copy = block(page, "Markdown, Block 2 in Spalte 2");
    await expect(copy).toBeFocused();
    await copy.getByRole("textbox", { name: "Inhalt" }).fill("Kopie");
    await pickUp(page, "Markdown, Block 2 in Spalte 2");
    // The form under the row closes while it moves.
    await expect(copy.getByRole("textbox", { name: "Inhalt" })).toBeHidden();
    await page.keyboard.press("ArrowUp");
    await expect(
      status.getByText("Markdown, Block 2 in Spalte 2 auf Position 1 von 2."),
    ).toBeAttached();
    await page.keyboard.press("Space");
    await expect.poll(() => shown(page)).toEqual([["", "Kopie,Links"], "Zwei", "Eins"]);

    // The other tab and back: the open form is still there, and so is its undo.
    const editor = block(page, "Markdown, Block 1 in Spalte 2").getByRole("textbox", {
      name: "Inhalt",
    });
    await page.getByRole("tab", { name: "Einstellungen" }).click();
    await expect(editor).toBeHidden();
    await page.getByRole("tab", { name: "Inhalt" }).click();
    await editor.press("ControlOrMeta+z");
    expect(await markdownIn(editor)).toBe("Links");

    // A new block goes behind the open one; behind the columns when that is inside them.
    await page.getByRole("button", { name: "Block", exact: true }).click();
    await page.getByRole("menuitem", { name: "Überschrift" }).click();
    await expect(block(page, "Überschrift, Block 2")).toBeFocused();

    await page.getByRole("button", { name: "Speichern" }).first().click();
    await expect(page.locator('[data-slot="save-status"]')).toHaveText("Gespeichert");
    const { draft } = (await (await page.request.get(`${API}/pages/${pageId}`)).json()).data;
    expect(draft.blocks.map(({ type }: { type: string }) => type)).toEqual([
      "columns",
      "heading",
      "markdown",
      "markdown",
    ]);
    expect(draft.blocks[0].columns[1]).toHaveLength(2);
  });
});

test("every form fits a narrow editor", async ({ page }) => {
  test.setTimeout(240_000);
  const photo = await uploadPhoto(page.request);
  const picture = { image: photo, alt: both("Hütte am Waldrand"), caption: both("Im Herbst") };
  const inner = [
    text("markdown", "Personal v2 ist die **zweite** Version meiner Website."),
    { id: "heading", type: "heading", text: both("Architektur"), level: 2 },
    { id: "image", type: "image", ...picture, width: "wide" },
    { id: "gallery", type: "gallery", layout: "grid", items: [picture] },
    {
      id: "table",
      type: "table",
      rows: [
        [both("Bereich"), both("Technik"), both("Seit")],
        [both("API"), both("Fastify"), both("2024")],
      ],
    },
    {
      id: "link",
      type: "link-button",
      label: both("Zur Live-Version"),
      url: "https://example.com/",
      style: "accent",
    },
    { id: "property", type: "property", property: "url" },
    { id: "divider", type: "divider", kind: "space", size: "m" },
  ];
  const names = [
    "Markdown",
    "Überschrift",
    "Bild",
    "Galerie",
    "Tabelle",
    "Link-Button",
    "Eigenschaft",
    "Trenner/Abstand",
  ];
  const blocks = [
    ...inner,
    {
      id: "columns",
      type: "columns",
      columns: [inner.map((each) => ({ ...each, id: `in-${each.id}` })), []],
    },
  ];
  await withBlocks(page, blocks, async () => {
    // 28rem for the editor's column, as it will be beside the preview; and the phone.
    const widths = { narrow: { width: 256 + 448, height: 956 }, iphone: DEVICES.iphone };
    for (const [name, size] of Object.entries(widths)) {
      await page.setViewportSize(size);
      for (const where of ["", " in Spalte 1"]) {
        for (const [index, type] of names.entries()) {
          const form = await openBlock(page, `${type}, Block ${index + 1}${where}`);
          if (type === "Galerie") {
            await form.getByRole("button", { name: "Bild 1", exact: true }).click();
          }
          await expectNoHorizontalOverflow(page);
        }
      }
      await openBlock(page, "Spalten, Block 9");
      await expectNoHorizontalOverflow(page);
      await saveScreenshot(page, `dashboard-blocks-${name}`);
    }
    // Open forms on every device, in both themes.
    for (const [device, size] of Object.entries(DEVICES)) {
      for (const theme of ["light", "dark"] as const) {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme: theme });
        for (const type of ["Markdown, Block 1", "Bild, Block 3", "Link-Button, Block 6"]) {
          await openBlock(page, type);
          await expectNoHorizontalOverflow(page);
          const slug = type.split(",")[0]!.toLowerCase();
          await saveScreenshot(page, `dashboard-blocks-${slug}-${device}-${theme}`);
        }
      }
    }
  });
});
