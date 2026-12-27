/**
 * Selects a station of an axis: its bar is pressed, and of the list only the station shows. The
 * server has selected the newest; without this script the list shows all of them.
 */
export function setUpAxis(axis: HTMLElement): void {
  const bars = [...axis.querySelectorAll<HTMLButtonElement>("[data-bar]")];
  const stations = [...axis.querySelectorAll<HTMLElement>("[data-station]")];
  for (const bar of bars) {
    bar.addEventListener("click", () => {
      for (const each of bars) each.setAttribute("aria-pressed", String(each === bar));
      for (const station of stations)
        station.toggleAttribute("data-selected", station.dataset.station === bar.dataset.bar);
    });
  }
}
