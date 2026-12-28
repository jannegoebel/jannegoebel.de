import { setUpCarousels } from "@jg/blocks/carousel";

/**
 * The galleries of a page: a click on an image opens the lightbox instead of the image's largest
 * variant, and carousels turn. Escape closes, the arrow keys and swiping turn, and after
 * the last image comes the first. The focus goes to "close" and back to the image when the lightbox closes.
 */
const SWIPE_PX = 50;
/** Sent to the link of the last image before it gets the focus back; its gallery may hide it. */
export const LIGHTBOX_CLOSED = "lightbox-closed";

export function setUpGalleries(root: Document): void {
  const dialog = root.querySelector<HTMLDialogElement>("[data-lightbox-dialog]");
  if (dialog) setUpLightbox(dialog, root);
  setUpCarousels(root.body);
}

function setUpLightbox(dialog: HTMLDialogElement, root: Document) {
  const image = dialog.querySelector<HTMLImageElement>("[data-lightbox-image]")!;
  const count = dialog.querySelector<HTMLElement>("[data-lightbox-count]")!;
  const caption = dialog.querySelector<HTMLElement>("[data-lightbox-caption]")!;
  const close = dialog.querySelector<HTMLButtonElement>("[data-lightbox-close]")!;
  const previous = dialog.querySelector<HTMLButtonElement>("[data-lightbox-previous]")!;
  const next = dialog.querySelector<HTMLButtonElement>("[data-lightbox-next]")!;
  let links: HTMLAnchorElement[] = [];
  let index = 0;

  function show(target: number) {
    index = (target + links.length) % links.length;
    const link = links[index]!;
    const source = link.querySelector("img");
    // Nothing of the last image while the next one loads: no colour beside a contained image.
    image.removeAttribute("src");
    image.srcset = source?.srcset ?? "";
    image.src = link.href;
    image.alt = source?.alt ?? "";
    caption.textContent = link.dataset.caption ?? "";
    count.textContent = `${index + 1} / ${links.length}`;
    dialog.setAttribute(
      "aria-label",
      (dialog.dataset.label ?? "")
        .replace("{number}", String(index + 1))
        .replace("{count}", String(links.length)),
    );
    for (const button of [previous, next]) {
      button.setAttribute("aria-disabled", String(links.length === 1));
    }
  }

  // On the document: a place of Jannegram comes and goes with its images.
  root.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-lightbox]");
    const gallery = link?.closest("[data-gallery]");
    if (!link || !gallery) return;
    event.preventDefault();
    links = [...gallery.querySelectorAll<HTMLAnchorElement>("a[data-lightbox]")];
    show(links.indexOf(link));
    dialog.showModal();
    close.focus();
  });

  close.addEventListener("click", () => dialog.close());
  previous.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") show(index - 1);
    else if (event.key === "ArrowRight") show(index + 1);
  });
  // A click on the scrim beside the image closes, as Escape does.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  let start: number | null = null;
  image.parentElement!.addEventListener("pointerdown", (event) => (start = event.clientX));
  image.parentElement!.addEventListener("pointerup", (event) => {
    if (start === null) return;
    const distance = event.clientX - start;
    start = null;
    if (Math.abs(distance) >= SWIPE_PX) show(distance < 0 ? index + 1 : index - 1);
  });
  dialog.addEventListener("close", () => {
    const link = links[index];
    link?.dispatchEvent(new CustomEvent(LIGHTBOX_CLOSED, { bubbles: true }));
    link?.focus();
  });
}
