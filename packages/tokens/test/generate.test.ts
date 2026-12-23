import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  fontsCss,
  generate,
  subsetCss,
  themeCss,
  toRem,
  tokensCss,
  type DesignTokens,
} from "../src/generate.ts";

const root = new URL("../", import.meta.url);
const tokens = JSON.parse(
  readFileSync(new URL("src/website.tokens.json", root), "utf8"),
) as DesignTokens;

/** The declarations of the first rule whose selector starts with `selector`. */
function declarations(css: string, selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `no rule for ${selector}`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return new Map(
    body
      .split(";")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const colon = line.indexOf(":");
        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      }),
  );
}

const minimal: DesignTokens = {
  name: "test",
  color: {
    themes: [
      { id: "light", name: "Light" },
      { id: "dark", name: "Dark" },
    ],
    tokens: [
      { name: "ink", value: { light: "#000000", dark: "#ffffff" } },
      { name: "brand", value: "#ff6900" },
      { name: "accent", value: "{brand}" },
      { name: "same", value: { light: "#111111", dark: "#111111" } },
    ],
  },
  type: { fonts: [], families: { mono: "mono" }, groups: [] },
};

describe("tokens.css", () => {
  const css = tokensCss(tokens);
  const light = declarations(css, ':root, [data-theme="light"]');
  const dark = declarations(css, '.dark, [data-theme="dark"]');

  test("declares every colour token in the first theme", () => {
    for (const token of tokens.color.tokens) {
      const value = typeof token.value === "string" ? token.value : token.value.light;
      const expected = value?.startsWith("{") ? `var(--${value.slice(1, -1)})` : value;
      assert.equal(light.get(`--${token.name}`), expected, token.name);
    }
  });

  test("the dark theme overrides only what changes, and re-declares aliases", () => {
    for (const token of tokens.color.tokens) {
      const name = `--${token.name}`;
      if (typeof token.value === "string") {
        assert.equal(dark.has(name), token.value.startsWith("{"), name);
      } else if (token.value.dark !== token.value.light) {
        assert.equal(dark.get(name), token.value.dark, name);
      } else {
        assert.equal(dark.has(name), false, name);
      }
    }
  });

  test("declares spacing, radius, breakpoints, devices, durations and font stacks", () => {
    // The plain :root rule follows the theme rules; "\n:root" skips `:root, [data-theme=…]`.
    const plain = declarations(css, "\n:root");
    for (const family of ["spacing", "radius", "breakpoint", "device", "duration"]) {
      for (const token of (tokens[family] as { tokens: { name: string; value: string }[] })
        .tokens) {
        assert.equal(plain.get(`--${token.name}`), token.value, token.name);
      }
    }
    assert.equal(plain.get("--font-mono"), tokens.type.families.mono);
  });

  test("grows the root font size from the 4xl breakpoint", () => {
    assert.match(css, /@media \(min-width: 2560px\) \{\n {2}html \{\n {4}font-size: 125%;/);
  });

  test("works without the large-screen breakpoint and keeps literal values", () => {
    const small = tokensCss(minimal);
    assert.doesNotMatch(small, /@media/);
    assert.equal(declarations(small, '.dark, [data-theme="dark"]').get("--accent"), "var(--brand)");
    assert.equal(declarations(small, '.dark, [data-theme="dark"]').has("--same"), false);
  });

  test("refuses tokens without themes or without a value for a theme", () => {
    assert.throws(
      () => tokensCss({ ...minimal, color: { themes: [], tokens: [] } }),
      /at least one colour theme/,
    );
    const broken: DesignTokens = {
      ...minimal,
      color: { themes: minimal.color.themes, tokens: [{ name: "x", value: { dark: "#000" } }] },
    };
    assert.throws(() => tokensCss(broken), /no value for theme "light"/);
  });
});

describe("theme.css", () => {
  const css = themeCss(tokens);
  const theme = declarations(css, "@theme inline");

  test("maps every colour to a Tailwind colour", () => {
    for (const token of tokens.color.tokens) {
      assert.equal(theme.get(`--color-${token.name}`), `var(--${token.name})`, token.name);
    }
  });

  test("sets the font stack, the breakpoints and the code radius", () => {
    assert.equal(theme.get("--font-mono"), tokens.type.families.mono);
    assert.equal(theme.get("--breakpoint-md"), "768px");
    assert.equal(theme.get("--breakpoint-4xl"), "2560px");
    assert.equal(theme.get("--radius-code"), "4px");
    assert.equal(theme.has("--radius-full"), false);
  });

  test("turns each type style into a utility sized in rem", () => {
    assert.deepEqual(
      [...declarations(css, "@utility type-hero")],
      [
        ["font-family", "var(--font-mono)"],
        ["font-size", "4.5rem"],
        ["line-height", "1"],
        ["font-weight", "700"],
      ],
    );
    assert.equal(declarations(css, "@utility type-body").get("line-height"), "1.5rem");
    const styles = tokens.type.groups.flatMap((group) => group.styles);
    assert.equal(css.match(/@utility type-/g)?.length, styles.length);
  });
});

describe("fonts.css", () => {
  test("imports one Fontsource file per weight and style", () => {
    assert.deepEqual(
      fontsCss(tokens)
        .split("\n")
        .filter((line) => line.startsWith("@import")),
      [
        '@import "@fontsource/ibm-plex-mono/300.css";',
        '@import "@fontsource/ibm-plex-mono/400.css";',
        '@import "@fontsource/ibm-plex-mono/400-italic.css";',
        '@import "@fontsource/ibm-plex-mono/500.css";',
        '@import "@fontsource/ibm-plex-mono/700.css";',
      ],
    );
  });
});

describe("toRem", () => {
  test("converts px at a 16px root and leaves other units alone", () => {
    assert.equal(toRem("16px"), "1rem");
    assert.equal(toRem("19.5px"), "1.2188rem");
    assert.equal(toRem("1.5rem"), "1.5rem");
  });
});

test("the committed stylesheets are up to date", () => {
  for (const [file, css] of Object.entries(generate(tokens))) {
    assert.equal(
      readFileSync(new URL(`css/${file}`, root), "utf8"),
      css,
      `css/${file} is stale: run pnpm --filter @jg/tokens build`,
    );
  }
});

test("the Fontsource files exist for every weight", () => {
  for (const line of fontsCss(tokens)
    .split("\n")
    .filter((entry) => entry.startsWith("@import"))) {
    const specifier = /"(.+)"/.exec(line)?.[1];
    assert.ok(specifier);
    assert.doesNotThrow(() => import.meta.resolve(specifier), specifier);
  }
});

describe("signals.css", () => {
  test("holds the signal colours alone, with their Tailwind theme", () => {
    const css = subsetCss(tokens, "signal-");
    const root = declarations(css, ":root");
    assert.deepEqual(
      [...root.keys()],
      tokens.color.tokens
        .filter(({ name }) => name.startsWith("signal-"))
        .map(({ name }) => `--${name}`),
    );
    assert.equal(root.get("--signal-red"), "#fb2c36");
    assert.equal(declarations(css, "@theme inline").get("--color-signal-red"), "var(--signal-red)");
    assert.ok(!css.includes("--background"), "nothing of the website's own theme");
  });

  test("declares what differs in another theme, and refuses an empty subset", () => {
    const css = subsetCss(minimal, "ink");
    assert.equal(declarations(css, ":root").get("--ink"), "#000000");
    assert.equal(declarations(css, ".dark").get("--ink"), "#ffffff");
    assert.ok(!subsetCss(minimal, "same").includes(".dark"), "equal in both themes");
    assert.throws(() => subsetCss(minimal, "nothing-"), /no colours starting with "nothing-"/);
    assert.throws(
      () => subsetCss({ ...minimal, color: { ...minimal.color, themes: [] } }, "ink"),
      /at least one colour theme/,
    );
  });
});
