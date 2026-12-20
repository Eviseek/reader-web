import type { FontId } from "@reader/shared";
import type { Appearance } from "../reader";

/**
 * CSS injected into the book's iframe via `renderer.setStyles`. The iframe is a
 * `blob:` document, so font URLs must be absolute (origin + /fonts/...).
 * Task 8 ships these woff2 files in apps/web/public/fonts/ under exactly these names.
 */
/** Same unicode-range split as @fontsource: the browser downloads latin-ext only when a page needs it (Czech diacritics). */
export const UNICODE_RANGE = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext": "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
} as const;

/**
 * Block (top and bottom) page margin. foliate copies the paginator's `margin` attribute into
 * `--_margin`, which sizes the empty header/footer grid rows above and below the text. Its default
 * left a ~48 px empty band under each bar; 0 lets the text run up to the bars.
 */
export const PAGE_MARGIN_BLOCK = "0px";

/** Latin-ext files are named like the latin ones with "-ext" before the style: literata-ext-bold.woff2. */
const extFile = (file: string) => file.replace(/-(regular|italic|bold)\.woff2$/, "-ext-$1.woff2");

export const FONT_FACES: Record<Exclude<FontId, "publisher" | "georgia">, { family: string; files: [string, number, "normal" | "italic"][] }> = {
  literata: {
    family: "Literata",
    files: [
      ["literata-regular.woff2", 400, "normal"],
      ["literata-italic.woff2", 400, "italic"],
      ["literata-bold.woff2", 700, "normal"],
    ],
  },
  inter: {
    family: "Inter",
    files: [
      ["inter-regular.woff2", 400, "normal"],
      ["inter-italic.woff2", 400, "italic"],
      ["inter-bold.woff2", 700, "normal"],
    ],
  },
  atkinson: {
    family: "Atkinson Hyperlegible",
    files: [
      ["atkinson-hyperlegible-regular.woff2", 400, "normal"],
      ["atkinson-hyperlegible-italic.woff2", 400, "italic"],
      ["atkinson-hyperlegible-bold.woff2", 700, "normal"],
    ],
  },
};

export const FONT_STACKS: Record<Exclude<FontId, "publisher">, string> = {
  literata: '"Literata", Georgia, serif',
  georgia: 'Georgia, "Times New Roman", serif',
  inter: '"Inter", system-ui, sans-serif',
  atkinson: '"Atkinson Hyperlegible", system-ui, sans-serif',
};

export const THEME_COLORS = {
  light: { background: "#fbf8f3", text: "#2b2622", link: "#8a4b1f" },
  dark: { background: "#1f1f1f", text: "#e8e6e3", link: "#9ecbff" },
} as const;

/**
 * One highlight color per theme. foliate draws highlights as an SVG layer on top of the text, so
 * the blend mode decides whether glyphs survive: `lighten` (dark) keeps the brighter of text and
 * highlight per channel, `darken` (light) the darker. The colors are chosen so the text always wins
 * (see styles.test.ts), and only the page background takes the highlight color.
 */
export const HIGHLIGHT = {
  light: { color: "#fbe7a1", opacity: "1", blendMode: "darken" },
  dark: { color: "#5a4a1f", opacity: "1", blendMode: "lighten" },
} as const;

/** Search match outline and flash colors (Task 12's match red). */
export const SEARCH_COLOR = { light: "#c93c37", dark: "#e5534b" } as const;

function fontFaces(origin: string): string {
  return Object.values(FONT_FACES)
    .flatMap(({ family, files }) =>
      files.flatMap(([file, weight, style]) =>
        (["latin", "latin-ext"] as const).map(
          (subset) =>
            `@font-face { font-family: "${family}"; src: url("${origin}/fonts/${subset === "latin" ? file : extFile(file)}") format("woff2"); ` +
            `font-weight: ${weight}; font-style: ${style}; font-display: swap; unicode-range: ${UNICODE_RANGE[subset]}; }`,
        ),
      ),
    )
    .join("\n");
}

export function bookCss(
  { theme, font }: Appearance,
  { textSize }: { textSize: number },
  origin: string,
): string {
  const c = THEME_COLORS[theme];
  const parts = [
    fontFaces(origin),
    `html { color-scheme: ${theme}; font-size: ${textSize}% !important; }`,
    `html, body { background-color: ${c.background} !important; color: ${c.text} !important; }`,
    `a:link, a:visited { color: ${c.link} !important; background-color: transparent !important; }`,
  ];
  if (theme === "dark") {
    // Publisher CSS often hard-codes dark text; let it inherit the theme color instead.
    parts.push(
      `body :is(p, div, span, li, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, td, th, em, i, b, strong, small, cite, sup, sub, pre, code) { color: inherit !important; }`,
    );
  }
  if (font !== "publisher") {
    parts.push(`body, p, li { font-family: ${FONT_STACKS[font]} !important; }`);
  }
  return parts.join("\n");
}
