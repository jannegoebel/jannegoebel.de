import { expect, type Page, test } from "@playwright/test";
import { PHOTO } from "../../src/dev-image.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";
import { give, markdownIn } from "../../src/markdown.ts";

// Images in the Markdown field with real uploads: pasted, dropped and chosen, while typing goes
// on; cancelled and failed. In a collection's description, which no other test sees.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };

test("images come into the text once they are ready, and leave nothing when they fail", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  const created = await page.request.post(`${API}/collections`, {
    headers: HEADERS,
    data: {
      type: "multiton",
      label: { de: `Markdown ${stamp}`, en: `Markdown ${stamp}` },
      slug: { de: `markdown-${stamp}`, en: `markdown-${stamp}` },
    },
  });
  const { id } = (await created.json()).data;
  const editor = page.getByRole("textbox", { name: "Beschreibung", exact: true });
  /** The files wait here until the test lets them go, so it can look at the placeholder. */
  let release: () => void = () => {};
  const hold = async (from: Page) => {
    const waiting = new Promise<void>((done) => (release = done));
    await from.route(
      (url) => url.searchParams.has("X-Amz-Signature"),
      async (route) => {
        await waiting;
        // Aborted by the page meanwhile when the upload was cancelled.
        await route.continue().catch(() => {});
      },
    );
  };
  try {
    await page.goto(`${DASHBOARD_URL}/collections/${id}/settings`);
    await editor.fill("Davor\nDanach");
    await hold(page);

    // Pasted after the first line; what is typed meanwhile stays around it.
    await page.keyboard.press("ControlOrMeta+Home");
    await page.keyboard.press("End");
    await give(editor, "paste", [{ name: "eins.jpg", bytes: PHOTO }]);
    await expect(page.getByText("eins.jpg")).toBeVisible();
    await page.keyboard.type(" und mehr");
    expect(await markdownIn(editor)).toBe("Davor und mehr\nDanach");
    release();
    await expect(editor).toHaveText(/upload:/, { timeout: 20_000 });
    expect(await markdownIn(editor)).toMatch(
      /^Davor und mehr\n\n!\[\]\(upload:[0-9a-f]{24}\)\n\nDanach$/,
    );
    await expect(page.getByText("eins.jpg")).toHaveCount(0);

    // Two at once, dropped and chosen, keep their order.
    await editor.fill("Text");
    await give(editor, "drop", [
      { name: "zwei.jpg", bytes: PHOTO },
      { name: "drei.jpg", bytes: PHOTO },
    ]);
    await expect.poll(async () => (await markdownIn(editor)).match(/upload:/g)?.length).toBe(2);
    await editor.fill("");
    await page
      .locator('input[type="file"]')
      .last()
      .setInputFiles({ name: "vier.jpg", mimeType: "image/jpeg", buffer: PHOTO });
    await expect(editor).toHaveText(/^!\[\]\(upload:[0-9a-f]{24}\)$/, { timeout: 20_000 });

    // Cancelled, nothing stays; a file that is no image says so until it is dismissed.
    await editor.fill("Text");
    await page.unrouteAll();
    await hold(page);
    await give(editor, "paste", [{ name: "abbruch.jpg", bytes: PHOTO }]);
    await page.getByRole("button", { name: "Upload von abbruch.jpg abbrechen" }).click();
    await expect(page.getByText("abbruch.jpg")).toHaveCount(0);
    release();
    await give(editor, "paste", [{ name: "kaputt.jpg", bytes: Buffer.from("kein Bild") }]);
    await expect(page.getByRole("alert").filter({ hasText: "nicht als Bild lesen" })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Hinweis zu kaputt.jpg schließen" }).click();
    await expect(page.getByText("kaputt.jpg")).toHaveCount(0);
    expect(await markdownIn(editor)).toBe("Text");
  } finally {
    await page.request.delete(`${API}/collections/${id}`, { headers: HEADERS });
  }
});
