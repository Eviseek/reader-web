"use client";

import { Button } from "@/components/ui/button";
import { TEXT_SIZE, useReaderSettings } from "@/lib/settings";

const segment =
  "h-7 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground " +
  "aria-pressed:bg-popover aria-pressed:text-foreground aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-border " +
  "outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * The 1 page / 2 pages toggle and the A− {size}% A+ control. Both show the user's
 * choice; ReaderView decides the effective layout (one page in narrow windows).
 */
export function LayoutControls() {
  const { pages, textSize, set } = useReaderSettings();

  return (
    <>
      <div role="group" aria-label="Page layout" className="flex rounded-lg bg-muted p-0.5">
        {([1, 2] as const).map((n) => (
          <button key={n} type="button" aria-pressed={pages === n} className={segment} onClick={() => set({ pages: n })}>
            {n === 1 ? "1 page" : "2 pages"}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Text size" className="flex items-center">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Smaller text"
          disabled={textSize <= TEXT_SIZE.min}
          onClick={() => set({ textSize: textSize - TEXT_SIZE.step })}
          className="font-serif text-xs"
        >
          A−
        </Button>
        <span data-testid="text-size" aria-live="polite" className="w-11 text-center text-xs tabular-nums text-muted-foreground">
          {textSize}%
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Larger text"
          disabled={textSize >= TEXT_SIZE.max}
          onClick={() => set({ textSize: textSize + TEXT_SIZE.step })}
          className="font-serif text-base"
        >
          A+
        </Button>
      </div>
    </>
  );
}
