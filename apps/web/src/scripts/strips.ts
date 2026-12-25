/**
 * Turns the pages of the overview's strips: the chevrons scroll the box by one page (5 strips, 10
 * from 2xl) and say which page it is. Without this script the box scrolls by hand.
 */
const WIDE = "(min-width: 1536px)";

export function setUpStrips(row: HTMLElement): void {
  const box = row.querySelector<HTMLElement>("[data-strips-box]");
  const previous = row.querySelector<HTMLButtonElement>("[data-strips-previous]");
  const next = row.querySelector<HTMLButtonElement>("[data-strips-next]");
  const status = row.querySelector<HTMLElement>("[data-strips-status]");
  if (!box || !previous || !next || !status) return;
  const strips = [...box.querySelectorAll<HTMLElement>("[data-strip]")];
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

  previous.addEventListener("click", () => page > 0 && show(page - 1, true));
  next.addEventListener("click", () => page < pages() - 1 && show(page + 1, true));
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
