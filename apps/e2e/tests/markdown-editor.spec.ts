import { expect, type Locator, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../src/browser-errors.ts";
import { PHOTO } from "../src/dev-image.ts";
import { DASHBOARD_URL } from "../src/environment.ts";
import { expectNoHorizontalOverflow } from "../src/overflow.ts";
import { saveScreenshot } from "../src/screenshot.ts";
import { forEachTheme } from "../src/themes.ts";

// The spike of phase 4 (S1) on /dev/markdown-editor: uploads are pretended there.

const editor = (page: Page) => page.getByRole("textbox", { name: "Inhalt" });
const saved = (page: Page) => page.getByTestId("saved");
const IMAGE = /!\[\]\(upload:[0-9a-f]+\)/;

async function open(page: Page) {
  await page.goto(`${DASHBOARD_URL}/dev/markdown-editor`);
  await expect(editor(page)).toBeVisible();
}

/** Pastes or drops files the way a browser does; Playwright has no call for it. */
async function give(target: Locator, type: "paste" | "drop", names: string[], text = "") {
  await target.evaluate(
    (element, { type, names, text, bytes }) => {
      const data = new DataTransfer();
      for (const name of names)
        data.items.add(new File([new Uint8Array(bytes)], name, { type: "image/jpeg" }));
      if (text) {
        data.setData("text/plain", text);
        data.setData("text/html", `<p>${text}</p>`);
      }
      const box = element.getBoundingClientRect();
      element.dispatchEvent(
        type === "paste"
          ? new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })
          : new DragEvent("drop", {
              dataTransfer: data,
              bubbles: true,
              cancelable: true,
              clientX: box.x + 40,
              clientY: box.y + 20,
            }),
      );
    },
    { type, names, text, bytes: [...PHOTO.subarray(0, 40_000)] },
  );
}

test("filling, typing, lists and shortcuts write plain Markdown", async ({ page }) => {
  const errors = collectBrowserErrors(page);
  await open(page);
  await editor(page).fill("Eins\nZwei");
  await expect(saved(page)).toHaveText("Eins\nZwei", { useInnerText: true });

  await editor(page).fill("");
  await editor(page).pressSequentially("- eins");
  await page.keyboard.press("Enter");
  await page.keyboard.type("zwei");
  await page.keyboard.press("Enter");
  // An empty item ends the list.
  await page.keyboard.press("Enter");
  await page.keyboard.type("9. neun");
  await page.keyboard.press("Enter");
  await page.keyboard.type("zehn");
  expect(await saved(page).textContent()).toBe("- eins\n- zwei\n9. neun\n10. zehn");

  await editor(page).fill("fett");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(saved(page)).toHaveText("**fett**");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(saved(page)).toHaveText("fett");
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("/x");
  await expect(saved(page)).toHaveText("[fett](/x)");
  expect(errors).toEqual([]);
});

test("an indent does not make code, as on the website", async ({ page }) => {
  await open(page);
  // What has the background of code.
  const code = () =>
    editor(page)
      .locator(".cm-line span")
      .evaluateAll((spans) =>
        spans
          .filter((span) => getComputedStyle(span).backgroundColor !== "rgba(0, 0, 0, 0)")
          .map((span) => span.textContent),
      );
  await editor(page).fill("    | Syntax | Text |\n| --- | --- |\n| a | b |\n\nx `Code`");
  await expect.poll(code).toEqual(["Code"]);
});

test("label, error and Tab work as in any other field", async ({ page }) => {
  await open(page);
  await page.getByText("Inhalt", { exact: true }).click();
  await expect(editor(page)).toBeFocused();
  await expect(editor(page)).toHaveAttribute("autocorrect", "on");
  await expect(editor(page)).toHaveAttribute("spellcheck", "true");

  await page.getByRole("checkbox", { name: "Show an error" }).click();
  await expect(editor(page)).toHaveAttribute("aria-invalid", "true");
  await expect(editor(page)).toHaveAccessibleDescription("Dieses Feld hat einen Fehler.");

  const before = await saved(page).textContent();
  await editor(page).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Bild einfügen" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(editor(page)).toBeFocused();
  expect(await saved(page).textContent()).toBe(before);
});

test("a pasted image lands where it was pasted while typing goes on", async ({ page }) => {
  await open(page);
  await editor(page).fill("Davor\n\nDanach");
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.press("End");
  await give(editor(page), "paste", ["eins.jpg"]);
  await expect(page.getByText("eins.jpg")).toBeVisible();
  await page.keyboard.type(" und mehr");
  // Nothing of it is text before it is done.
  expect(await saved(page).textContent()).toBe("Davor und mehr\n\nDanach");
  await expect(saved(page)).toHaveText(IMAGE);
  expect(await saved(page).textContent()).toMatch(
    /^Davor und mehr\n\n!\[\]\(upload:[0-9a-f]+\)\n\nDanach$/,
  );
  await expect(page.getByText("eins.jpg")).toHaveCount(0);

  // The cursor is still where the typing was; undo takes the image alone.
  await page.keyboard.type("!");
  expect(await saved(page).textContent()).toMatch(/^Davor und mehr!\n/);
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await saved(page).textContent()).toBe("Davor und mehr\n\nDanach");
});

test("typing and deleting around a placeholder keep every line break", async ({ page }) => {
  await open(page);
  await editor(page).fill("Eins\nZwei");
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.press("End");
  await give(editor(page), "paste", ["eins.jpg"]);
  await expect(page.getByText("eins.jpg")).toBeVisible();
  await page.keyboard.type("ab");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await page.keyboard.type("neu");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Home");
  await page.keyboard.type("x");
  await page.keyboard.press("Delete");
  expect(await saved(page).textContent()).toBe("Einsa\nneu\nxwei");
  await expect(saved(page)).toHaveText(IMAGE);
  expect(await saved(page).textContent()).toMatch(
    /^Einsa\n\n!\[\]\(upload:[0-9a-f]+\)\n\nneu\nxwei$/,
  );
});

test("an image in an empty text leaves the cursor below it", async ({ page }) => {
  await open(page);
  await editor(page).fill("");
  await give(editor(page), "paste", ["eins.jpg"]);
  await expect(saved(page)).toHaveText(IMAGE);
  await page.keyboard.type("Text");
  expect(await saved(page).textContent()).toMatch(/^!\[\]\(upload:[0-9a-f]+\)\n\nText$/);
});

test("several dropped images keep their order; text beside a picture wins", async ({ page }) => {
  await open(page);
  await editor(page).fill("Text");
  await give(editor(page), "drop", ["eins.jpg", "zwei.jpg"]);
  await expect(page.getByText(/^(eins|zwei)\.jpg$/)).toHaveText(["eins.jpg", "zwei.jpg"]);
  await expect
    .poll(async () => (await saved(page).textContent())?.match(/upload:/g)?.length)
    .toBe(2);

  await editor(page).fill("");
  await give(editor(page), "paste", ["word.jpg"], "Aus Word");
  await expect(saved(page)).toHaveText("Aus Word");
});

test("a change right after React showed the one before is kept", async ({ page }) => {
  await open(page);
  await editor(page).fill("");
  await expect(saved(page)).toHaveText("");
  // A slow commit makes React pause before its effects. A "b" that arrives in that pause was once
  // replaced by the late "a".
  await saved(page).evaluate((element) => {
    const { set } = Object.getOwnPropertyDescriptor(Node.prototype, "textContent")!;
    Object.defineProperty(element, "textContent", {
      configurable: true,
      set(text: string) {
        set!.call(element, text);
        const until = performance.now() + 50;
        while (performance.now() < until);
      },
    });
    const observer = new MutationObserver(() => {
      observer.disconnect();
      Reflect.deleteProperty(element, "textContent");
      document.execCommand("insertText", false, "b");
    });
    observer.observe(element, { childList: true });
    // From a timer, as an upload that is done: React runs the effects of a key press at once.
    setTimeout(() => document.execCommand("insertText", false, "a"));
  });
  await expect(saved(page)).toHaveText("ab");
  await page.keyboard.type("c");
  await expect(saved(page)).toHaveText("abc");

  // A change from outside still arrives, also one back to an earlier text.
  await page.getByRole("button", { name: "Reset text" }).click();
  await expect(editor(page)).toContainText("Personal v2");
  await editor(page).fill("Text");
  await page.getByRole("button", { name: "Reset text" }).click();
  await expect(editor(page)).toContainText("Personal v2");
});

test("cancelling and failing leave no text behind", async ({ page }) => {
  await open(page);
  await editor(page).fill("Text");
  await give(editor(page), "paste", ["eins.jpg"]);
  await page.getByRole("button", { name: "Upload von eins.jpg abbrechen" }).click();
  await expect(page.getByText("eins.jpg")).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Uploads fail" }).click();
  await give(editor(page), "paste", ["zwei.jpg"]);
  await expect(page.getByRole("alert")).toHaveText("Die Datei ließ sich nicht als Bild lesen.", {
    timeout: 10_000,
  });
  await page.getByRole("button", { name: "Hinweis zu zwei.jpg schließen" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(saved(page)).toHaveText("Text");
});

test("each language has its own text, undo and uploads", async ({ page }) => {
  await open(page);
  await editor(page).fill("Deutsch");
  await give(editor(page), "paste", ["eins.jpg"]);
  await page.getByRole("tab", { name: "EN" }).click();
  await editor(page).fill("English");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(saved(page)).toHaveText("");
  await page.getByRole("tab", { name: "DE" }).click();
  await expect(saved(page)).toHaveText(IMAGE);
  await expect(saved(page)).toContainText("Deutsch");
});

forEachTheme((theme) => {
  test(`fits every device (${theme})`, async ({ page }) => {
    await open(page);
    await editor(page).click();
    await give(editor(page), "paste", ["eins.jpg"]);
    await expect(page.getByText("Wird hochgeladen")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await saveScreenshot(page, `dashboard-dev-markdown-editor-${theme}`);
  });
});
