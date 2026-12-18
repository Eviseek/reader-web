/** The fade of everything auto-hide shows and hides (#8); instant with reduced motion. */
export const FADE = "transition-opacity duration-200 motion-reduce:transition-none";

/**
 * The overlay sidebar's backdrop tint. The bar zones sit above the backdrop (they must keep the
 * pointer), so they draw the same tint over themselves while it is up: one shared constant, so
 * the page and the bars can't drift into visible bands.
 */
export const BACKDROP_TINT = "bg-black/30";
