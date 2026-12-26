/** The fade of everything auto-hide shows and hides (#8); instant with reduced motion. */
export const FADE = "transition-opacity duration-200 motion-reduce:transition-none";

/**
 * The slide of the bars and the overlay sidebar (#18): they move out of view as they fade.
 * Tailwind 4's `translate-*` sets the CSS `translate` property (not `transform`), so that is what
 * the transition names. Instant with reduced motion. Its length is `CHROME_MOTION_MS`.
 */
export const SLIDE = "transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none";
/** How long `FADE` and `SLIDE` take, for code that must wait them out (an exit before unmount). */
export const CHROME_MOTION_MS = 200;

/**
 * The overlay sidebar's backdrop tint. The bar zones sit above the backdrop (they must keep the
 * pointer), so they draw the same tint over themselves while it is up: one shared constant, so
 * the page and the bars can't drift into visible bands.
 */
export const BACKDROP_TINT = "bg-black/30";

/**
 * Outline icon button in the top bar's icon group: plain icon, subtle rounded background on
 * hover or while it is pressed. Shared by the bookmark and select-mode buttons.
 */
export const TOOLBAR_ICON_BUTTON =
  "text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground dark:aria-pressed:bg-white/10 [&_svg]:size-4.5";
export const TOOLBAR_ICON_STROKE = 1.75;

/** Mobile bar controls are at least 44×44 px (WCAG 2.5.5); added to `TOOLBAR_ICON_BUTTON`. */
export const MOBILE_TOUCH_TARGET = "size-11";

/**
 * The mobile bottom bar's icon buttons. While a button's panel (or the contents view) is open
 * (`aria-expanded`), it shows the accent colour, the rust of the chapter headings
 * (`--group-heading`, ≥ 4.5:1 on `--reading` in both themes), on the same tint as a pressed
 * toolbar button, so the state isn't told by colour alone.
 */
export const MOBILE_BAR_BUTTON =
  "size-11 text-muted-foreground hover:text-foreground aria-expanded:bg-muted aria-expanded:text-group-heading aria-expanded:hover:text-group-heading dark:aria-expanded:bg-white/10 [&_svg]:size-5";
