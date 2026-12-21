import type { FontId } from "@reader/shared";
import type { Appearance } from "../reader";

/**
 * CSS injected into the book's iframe via `renderer.setStyles`. The iframe is a
 * `blob:` document, so font URLs must be absolute (origin + /fonts/...).
 * Task 8 ships these woff2 files in apps/web/public/fonts/ under exactly these names.
 */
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

/** One highlight color per theme (global constraints). */
export const HIGHLIGHT = {
  light: { color: "#fbe7a1", opacity: "1", blendMode: "multiply" },
  dark: { color: "#8a6d1f", opacity: "0.55", blendMode: "normal" },
} as const;

/** Search match outline and flash colors (Task 12's match red). */
export const SEARCH_COLOR = { light: "#c93c37", dark: "#e5534b" } as const;

function fontFaces(origin: string): string {
  return Object.values(FONT_FACES)
    .flatMap(({ family, files }) =>
      files.map(
        ([file, weight, style]) =>
          `@font-face { font-family: "${family}"; src: url("${origin}/fonts/${file}") format("woff2"); ` +
          `font-weight: ${weight}; font-style: ${style}; font-display: swap; }`,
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
    `a:link, a:visited { color: ${c.link} !important; }`,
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
