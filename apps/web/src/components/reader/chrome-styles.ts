/** The fade of everything auto-hide shows and hides (#8); instant with reduced motion. */
export const FADE = "transition-opacity duration-200 motion-reduce:transition-none";

/**
 * The overlay sidebar's backdrop tint. The bar zones sit above the backdrop (they must keep the
 * pointer), so they draw the same tint over themselves while it is up: one shared constant, so
 * the page and the bars can't drift into visible bands.
 */
export const BACKDROP_TINT = "bg-black/30";

/**
 * Outline icon button in the top bar's icon group: plain icon, subtle rounded background on
 * hover or while its menu is open / it is pressed. Shared by the bookmark and select-mode buttons.
 */
export const TOOLBAR_ICON_BUTTON =
  "text-muted-foreground hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground dark:aria-expanded:bg-white/10 dark:aria-pressed:bg-white/10 [&_svg]:size-4.5";
export const TOOLBAR_ICON_STROKE = 1.75;
