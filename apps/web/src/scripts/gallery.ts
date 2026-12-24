/**
 * The galleries of a page: a click on an image opens the lightbox instead of the image's largest
 * variant, and carousels get their buttons. Escape closes, the arrow keys and swiping turn, the end
 * is the end. The focus goes to "close" and back to the image when the lightbox closes.
 */
const SWIPE_PX = 50;

export function setUpGalleries(root: Document): void {
  const dialog = root.querySelector<HTMLDialogElement>("[data-lightbox-dialog]");
  if (dialog) setUpLightbox(dialog, root);
  for (const gallery of root.querySelectorAll<HTMLElement>("[data-gallery]"))
    setUpCarousel(gallery);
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
    if (target < 0 || target >= links.length) return;
    index = target;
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
    previous.setAttribute("aria-disabled", String(index === 0));
    next.setAttribute("aria-disabled", String(index === links.length - 1));
  }

  for (const gallery of root.querySelectorAll<HTMLElement>("[data-gallery]")) {
    const own = [...gallery.querySelectorAll<HTMLAnchorElement>("a[data-lightbox]")];
    own.forEach((link, position) =>
      link.addEventListener("click", (event) => {
        event.preventDefault();
        links = own;
        show(position);
        dialog.showModal();
        close.focus();
      }),
    );
  }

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
  dialog.addEventListener("close", () => links[index]?.focus());
}

function setUpCarousel(gallery: HTMLElement) {
  const track = gallery.querySelector<HTMLElement>("[data-scroll-x]");
  const previous = gallery.querySelector<HTMLButtonElement>('[data-carousel="previous"]');
  const next = gallery.querySelector<HTMLButtonElement>('[data-carousel="next"]');
  if (!track || !previous || !next) return;
  const step = () => {
    const item = track.firstElementChild as HTMLElement | null;
    const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
    return (item?.offsetWidth ?? track.clientWidth) + gap;
  };
  const update = () => {
    previous.setAttribute("aria-disabled", String(track.scrollLeft <= 1));
    next.setAttribute(
      "aria-disabled",
      String(track.scrollLeft + track.clientWidth >= track.scrollWidth - 1),
    );
  };
  previous.hidden = false;
  next.hidden = false;
  previous.addEventListener("click", () => track.scrollBy({ left: -step(), behavior: "smooth" }));
  next.addEventListener("click", () => track.scrollBy({ left: step(), behavior: "smooth" }));
  track.addEventListener("scroll", update, { passive: true });
  update();
}
