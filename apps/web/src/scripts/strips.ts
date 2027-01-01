/**
 * The overview's strips. The chevrons scroll the box by one page (5 strips, 10 from 2xl) and say
 * which page it is; without this script the box scrolls by hand. And one strip at a time opens
 * under the pointer or with the focus.
 */
const WIDE = "(min-width: 1536px)";
/** Passing by opens nothing. */
const OPEN_AFTER = 250;
/** Everything moves when a strip closes, so it waits for a pointer that comes back. */
const CLOSE_AFTER = 1_500;

export function setUpStrips(row: HTMLElement): void {
  const box = row.querySelector<HTMLElement>("[data-strips-box]");
  const previous = row.querySelector<HTMLButtonElement>("[data-strips-previous]");
  const next = row.querySelector<HTMLButtonElement>("[data-strips-next]");
  const status = row.querySelector<HTMLElement>("[data-strips-status]");
  if (!box || !previous || !next || !status) return;
  const strips = [...box.querySelectorAll<HTMLElement>("[data-strip]")];
  const open = setUpOpening(box);
  const wide = matchMedia(WIDE);
  let page = 0;

  const perPage = () => (wide.matches ? 10 : 5);
  const pages = () => Math.max(1, Math.ceil(strips.length / perPage()));

  function show(target: number, announce: boolean) {
    page = Math.min(Math.max(target, 0), pages() - 1);
    const first = strips[page * perPage()];
    box!.scrollTo({ left: first ? first.offsetLeft - box!.offsetLeft : 0, behavior: "smooth" });
    const many = pages() > 1;
    previous!.hidden = !many;
    next!.hidden = !many;
    previous!.setAttribute("aria-disabled", String(page === 0));
    next!.setAttribute("aria-disabled", String(page === pages() - 1));
    if (announce) {
      status!.textContent = (status!.dataset.text ?? "")
        .replace("{page}", String(page + 1))
        .replace("{count}", String(pages()));
    }
  }

  function turn(target: number) {
    if (target < 0 || target >= pages()) return;
    // At once: where the next page starts is only right with every strip closed.
    box!.dataset.still = "";
    open(null);
    show(target, true);
    delete box!.dataset.still;
  }

  previous.addEventListener("click", () => turn(page - 1));
  next.addEventListener("click", () => turn(page + 1));
  // Scrolled by hand or by focus (Tab into the next page): the buttons follow.
  box.addEventListener("scrollend", () => {
    const index = strips.findIndex(
      (strip) => strip.offsetLeft - box.offsetLeft >= box.scrollLeft - 1,
    );
    const current = Math.floor(Math.max(index, 0) / perPage());
    if (current !== page) {
      page = current;
      previous.setAttribute("aria-disabled", String(page === 0));
      next.setAttribute("aria-disabled", String(page === pages() - 1));
    }
  });
  wide.addEventListener("change", () => show(0, false));
  show(0, false);
}

/**
 * Opens the strip under the pointer or with the focus. Between two strips the open one stays, and
 * beside the row for a while, unless another one still has the pointer or the focus. Returns what opens a strip at once, or closes it with null.
 */
function setUpOpening(box: HTMLElement): (strip: Element | null) => void {
  let timer = 0;
  const open = (strip: Element | null) => {
    clearTimeout(timer);
    for (const other of box.querySelectorAll("[data-open]")) {
      if (other !== strip) other.removeAttribute("data-open");
    }
    strip?.setAttribute("data-open", "");
  };
  const openLater = (strip: Element | null, after: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => open(strip), after);
  };
  /** The strip under the pointer or with the focus of the keyboard, if any. */
  const held = () => box.querySelector("[data-strip] > a:is(:hover, :focus-visible)");
  const stripOf = (event: Event) => (event.target as Element).closest("[data-strip] > a");

  box.addEventListener("pointerover", (event) => {
    const strip = stripOf(event);
    if (strip) openLater(strip, OPEN_AFTER);
    else clearTimeout(timer);
  });
  box.addEventListener("pointerleave", () => openLater(held(), CLOSE_AFTER));
  box.addEventListener("focusin", (event) => {
    const strip = stripOf(event);
    if (strip?.matches(":focus-visible")) openLater(strip, OPEN_AFTER);
  });
  box.addEventListener("focusout", (event) => {
    if (!box.contains(event.relatedTarget as Node | null)) openLater(held(), CLOSE_AFTER);
  });
  // Back from the subpage nothing is open: the pointer may be anywhere.
  window.addEventListener("pagehide", () => open(null));
  return open;
}
