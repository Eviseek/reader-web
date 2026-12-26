export type PageTurn = "next" | "prev";

/** Keys are `KeyboardEvent.key` values; Space is `" "`. */
export const DEFAULT_PAGE_KEYS: Readonly<Record<string, PageTurn>> = {
  ArrowRight: "next",
  ArrowDown: "next",
  PageDown: "next",
  " ": "next",
  ArrowLeft: "prev",
  ArrowUp: "prev",
  PageUp: "prev",
};

// Controls that use the arrow keys themselves.
const OWN_ARROWS = "[role=slider], [role=radio], [role=menu], [role=menuitem], [role=menuitemradio], [role=tab], [role=listbox], [role=dialog]";
const PRESSABLE = "button, a[href], [role=button]";

type Target = { tagName?: string; isContentEditable?: boolean; closest?: (selector: string) => unknown } | null;

/**
 * Which page turn a key press means, or null to leave it alone. Duck-typed on the target:
 * events forwarded from the book's iframe come from another realm, so `instanceof` fails.
 */
export function pageTurnFor(
  e: Pick<KeyboardEvent, "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey" | "defaultPrevented" | "target">,
  keys: Readonly<Record<string, PageTurn>> = DEFAULT_PAGE_KEYS,
): PageTurn | null {
  // Shift+arrows extend a text selection; the other modifiers are browser shortcuts.
  if (e.defaultPrevented || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return null;
  if (!Object.hasOwn(keys, e.key)) return null;
  const t = e.target as Target;
  if (t?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t?.tagName?.toUpperCase() ?? "")) return null;
  if (t?.closest?.(OWN_ARROWS)) return null;
  // Space presses a focused button or link; it only turns the page elsewhere.
  if (e.key === " " && t?.closest?.(PRESSABLE)) return null;
  return keys[e.key];
}
