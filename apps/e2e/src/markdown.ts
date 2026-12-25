import type { Locator } from "@playwright/test";

/** The Markdown in an editor, as it would be saved: its lines, without upload placeholders. */
export const markdownIn = (editor: Locator): Promise<string> =>
  editor.evaluate((element) =>
    [...element.querySelectorAll(".cm-line")].map((line) => line.textContent).join("\n"),
  );

/** Drags files over an element, or pastes or drops them, the way a browser does. */
export async function give(
  target: Locator,
  type: "paste" | "drop" | "dragover",
  files: { name: string; bytes: Buffer }[],
  text = "",
): Promise<void> {
  await target.evaluate(
    (element, { type, files, text }) => {
      const data = new DataTransfer();
      for (const { name, base64 } of files) {
        const bytes = Uint8Array.from(atob(base64), (each) => each.charCodeAt(0));
        data.items.add(new File([bytes], name, { type: "image/jpeg" }));
      }
      if (text) {
        data.setData("text/plain", text);
        data.setData("text/html", `<p>${text}</p>`);
      }
      const box = element.getBoundingClientRect();
      element.dispatchEvent(
        type === "paste"
          ? new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })
          : new DragEvent(type, {
              dataTransfer: data,
              bubbles: true,
              cancelable: true,
              clientX: box.x + 40,
              clientY: box.y + 20,
            }),
      );
    },
    {
      type,
      files: files.map(({ name, bytes }) => ({ name, base64: bytes.toString("base64") })),
      text,
    },
  );
}
