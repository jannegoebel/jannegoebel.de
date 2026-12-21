/** Also read by the inline script in Layout.astro, which applies the theme before the first paint. */
export const THEME_STORAGE_KEY = "jannegoebel-website-theme";

/** Switches between light and dark and keeps the choice in this browser. */
export function toggleTheme(): void {
  const dark = !document.documentElement.classList.contains("dark");
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
  } catch {
    // Storage may be unavailable, e.g. in a private window; the choice then lasts for this page.
  }
}
