import { test } from "@playwright/test";

/**
 * Declares visual tests once per theme, through the system setting both apps follow by default.
 * Tests of behaviour do not need it; they run once per device.
 */
export function forEachTheme(declare: (theme: "light" | "dark") => void): void {
  for (const theme of ["light", "dark"] as const) {
    test.describe(theme, () => {
      test.use({ colorScheme: theme });
      declare(theme);
    });
  }
}
