/**
 * What a bar zone shows while its bar is hidden (#8, #23): the chapter at the top and the page
 * count at the bottom, in the muted grey. Shared by the desktop and the mobile bars.
 *
 * - `desktop`: the chapter centred, both at 12 px (today's look).
 * - `mobile` (#23, owner decision 6): the chapter in the top-left corner and the count in the
 *   bottom-right one, both 11 px, same grey at full opacity (≥ 4.5:1 against `--reading`).
 */
export type AmbientVariant = "desktop" | "mobile";

export function AmbientChapter({ label, variant }: { label: string | undefined; variant: AmbientVariant }) {
  const mobile = variant === "mobile";
  return (
    <div className={`flex h-full items-center ${mobile ? "justify-start px-4" : "justify-center px-16"}`}>
      {label && (
        <p
          data-testid="ambient-chapter"
          className={`min-w-0 truncate text-muted-foreground ${mobile ? "text-left text-[11px]" : "text-xs"}`}
        >
          {label}
        </p>
      )}
    </div>
  );
}

export function AmbientPage({ count, variant }: { count: string | null; variant: AmbientVariant }) {
  const mobile = variant === "mobile";
  return (
    <div className={`flex h-full items-center justify-end ${mobile ? "px-4" : "px-4 sm:px-5"}`}>
      {count !== null && (
        <p data-testid="ambient-page" className={`tabular-nums text-muted-foreground ${mobile ? "text-[11px]" : "text-xs"}`}>
          {count}
        </p>
      )}
    </div>
  );
}
