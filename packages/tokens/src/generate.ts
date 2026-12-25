/**
 * Turns the website design system's tokens.json into the stylesheets the apps import: CSS
 * variables (tokens.css), the Tailwind theme (theme.css), the font faces (fonts.css), and the
 * signal colours alone (signals.css) for the dashboard, which has its own theme.
 */

type Themed = string | Record<string, string>;

export type Token = { name: string; value: Themed; usage?: string };
export type TokenFamily = { note?: string; tokens: Token[] };
export type TypeStyle = {
  name: string;
  fontSize: string;
  lineHeight: string | number;
  fontWeight: number;
};
export type DesignTokens = {
  name: string;
  color: { themes: { id: string; name: string }[]; tokens: Token[] };
  type: {
    fonts: { family: string; file: string; weight: string; style?: string }[];
    families: Record<string, string>;
    groups: { name: string; family: string; styles: TypeStyle[] }[];
  };
  [family: string]: unknown;
};

const HEADER = "/* Generated from src/website.tokens.json by scripts/build.ts. Do not edit. */";

/** From this breakpoint on the root font size grows, and everything sized in rem with it. */
const LARGE_SCREEN_BREAKPOINT = "bp-4xl";
const LARGE_SCREEN_ROOT_SIZE = "125%";

/** Token families that are neither colours nor type, in the order they appear in the file. */
const PLAIN_FAMILIES = ["spacing", "radius", "breakpoint", "device", "duration"] as const;

const ALIAS = /^\{([A-Za-z0-9][A-Za-z0-9_.-]*)\}$/;

function cssValue(value: string): string {
  const alias = ALIAS.exec(value);
  return alias ? `var(--${alias[1]})` : value;
}

function isAlias(value: Themed): value is string {
  return typeof value === "string" && ALIAS.test(value);
}

function valueFor(value: Themed, theme: string, fallback: string): string {
  if (typeof value === "string") return value;
  const own = value[theme] ?? value[fallback];
  if (own === undefined) throw new Error(`token has no value for theme "${theme}"`);
  return own;
}

function family(tokens: DesignTokens, name: string): Token[] {
  const entry = tokens[name] as TokenFamily | undefined;
  return entry?.tokens ?? [];
}

function block(selector: string, lines: string[]): string {
  return `${selector} {\n${lines.map((line) => `  ${line}`).join("\n")}\n}`;
}

/** px → rem at a 16px root, so sizes grow with the large-screen root size. */
export function toRem(length: string): string {
  const px = /^(\d+(?:\.\d+)?)px$/.exec(length);
  if (!px) return length;
  const rem = Number(px[1]) / 16;
  return `${Number(rem.toFixed(4))}rem`;
}

export function tokensCss(tokens: DesignTokens): string {
  const [light, ...others] = tokens.color.themes.map((theme) => theme.id);
  if (!light) throw new Error("tokens.json needs at least one colour theme");

  const sections = [HEADER];
  sections.push(
    block(
      `:root, [data-theme="${light}"]`,
      tokens.color.tokens.map(
        (token) => `--${token.name}: ${cssValue(valueFor(token.value, light, light))};`,
      ),
    ),
  );

  for (const theme of others) {
    // A theme declares only what differs, plus every alias, so an alias resolves against this
    // theme's values even when the theme is set on an element below the root.
    const lines = tokens.color.tokens
      .filter(
        (token) =>
          isAlias(token.value) ||
          (typeof token.value !== "string" &&
            token.value[theme] !== undefined &&
            token.value[theme] !== token.value[light]),
      )
      .map((token) => `--${token.name}: ${cssValue(valueFor(token.value, theme, light))};`);
    sections.push(block(`.${theme}, [data-theme="${theme}"]`, lines));
  }

  const plain = PLAIN_FAMILIES.flatMap((name) => family(tokens, name)).map(
    (token) => `--${token.name}: ${String(token.value)};`,
  );
  const fonts = Object.entries(tokens.type.families).map(
    ([key, stack]) => `--font-${key}: ${stack};`,
  );
  sections.push(block(":root", [...plain, ...fonts]));

  const largeScreen = family(tokens, "breakpoint").find(
    (token) => token.name === LARGE_SCREEN_BREAKPOINT,
  );
  if (largeScreen) {
    sections.push(
      `@media (min-width: ${String(largeScreen.value)}) {\n  html {\n    font-size: ${LARGE_SCREEN_ROOT_SIZE};\n  }\n}`,
    );
  }

  return `${sections.join("\n\n")}\n`;
}

export function themeCss(tokens: DesignTokens): string {
  const colors = tokens.color.tokens.map((token) => `--color-${token.name}: var(--${token.name});`);
  // Literal stacks: `--font-mono: var(--font-mono)` would refer to itself inside the theme.
  const fonts = Object.entries(tokens.type.families).map(
    ([key, stack]) => `--font-${key}: ${stack};`,
  );
  const breakpoints = family(tokens, "breakpoint").map(
    (token) => `--breakpoint-${token.name.replace(/^bp-/, "")}: ${String(token.value)};`,
  );
  const radii = family(tokens, "radius")
    .filter((token) => !["radius-none", "radius-full"].includes(token.name))
    .map((token) => `--${token.name}: ${String(token.value)};`);

  const theme = block("@theme inline", [...colors, ...fonts, ...breakpoints, ...radii]);

  // Type styles as utilities (`type-hero`, `type-body` …): they set size, line height and weight
  // together and leave Tailwind's own `text-*` scale untouched.
  const utilities = tokens.type.groups.flatMap((group) =>
    group.styles.map((style) => {
      const lineHeight =
        typeof style.lineHeight === "number" ? String(style.lineHeight) : toRem(style.lineHeight);
      return block(`@utility type-${style.name}`, [
        `font-family: var(--font-${group.family});`,
        `font-size: ${toRem(style.fontSize)};`,
        `line-height: ${lineHeight};`,
        `font-weight: ${style.fontWeight};`,
      ]);
    }),
  );

  return `${[HEADER, theme, ...utilities].join("\n\n")}\n`;
}

/** The colours whose name starts with `prefix`: variables for every theme and their Tailwind theme. */
export function subsetCss(tokens: DesignTokens, prefix: string): string {
  const [light, ...others] = tokens.color.themes.map((theme) => theme.id);
  if (!light) throw new Error("tokens.json needs at least one colour theme");
  const subset = tokens.color.tokens.filter((token) => token.name.startsWith(prefix));
  if (subset.length === 0) throw new Error(`tokens.json has no colours starting with "${prefix}"`);
  const line = (token: Token, theme: string) =>
    `--${token.name}: ${cssValue(valueFor(token.value, theme, light))};`;

  const sections = [
    HEADER,
    block(
      ":root",
      subset.map((token) => line(token, light)),
    ),
  ];
  for (const theme of others) {
    const differing = subset.filter(
      (token) =>
        typeof token.value !== "string" &&
        token.value[theme] !== undefined &&
        token.value[theme] !== token.value[light],
    );
    if (differing.length > 0) {
      sections.push(
        block(
          `.${theme}`,
          differing.map((token) => line(token, theme)),
        ),
      );
    }
  }
  sections.push(
    block(
      "@theme inline",
      subset.map((token) => `--color-${token.name}: var(--${token.name});`),
    ),
  );
  return `${sections.join("\n\n")}\n`;
}

export function fontsCss(tokens: DesignTokens, packageName = "@fontsource/ibm-plex-mono"): string {
  const imports = tokens.type.fonts.map((font) => {
    const suffix = font.style === "italic" ? "-italic" : "";
    return `@import "${packageName}/${font.weight}${suffix}.css";`;
  });
  return `${[HEADER, ...imports].join("\n")}\n`;
}

export function generate(
  tokens: DesignTokens,
): Record<"tokens.css" | "theme.css" | "fonts.css" | "signals.css", string> {
  return {
    "tokens.css": tokensCss(tokens),
    "theme.css": themeCss(tokens),
    "fonts.css": fontsCss(tokens),
    "signals.css": subsetCss(tokens, "signal-"),
  };
}
