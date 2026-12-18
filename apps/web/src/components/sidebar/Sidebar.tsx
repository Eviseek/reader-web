"use client";

import { useEffect, useRef, useState } from "react";
import { PanelLeftClose, Pin, Search } from "lucide-react";
import { toast } from "sonner";
import { useReaderSettings } from "@/lib/settings";
import { useReaderContext } from "../reader/reader-context";
import { BACKDROP_TINT, FADE } from "../reader/chrome-styles";
import { useEngagement } from "../reader/use-auto-hide";
import { BookHeader } from "./BookHeader";
import { BookmarkList } from "./BookmarkList";
import { ChapterList } from "./ChapterList";
import { HighlightList } from "./HighlightList";
import { SearchPanel } from "./SearchPanel";
import { SidebarTabs, type SidebarTab } from "./SidebarTabs";

export const SIDEBAR_WIDTH = 280;

const iconButton =
  "flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-muted aria-pressed:text-foreground dark:aria-pressed:bg-white/10";

/**
 * The sidebar panel. `overlay` (unpinned, or a narrow viewport) lays it over the page with a
 * backdrop and closes it after a jump; pinned, it sits beside the page. An overlay sidebar
 * fades out with the bars when they auto-hide (#8), and stays open in the settings; it is held
 * up while the pointer or keyboard focus is inside it.
 */
export function Sidebar({ overlay }: { overlay: boolean }) {
  const { book, jump: jumpTo, sidebar, chrome } = useReaderContext();
  const { resync, ...engagement } = useEngagement((on) => chrome.hold("sidebar", on));
  // Pinning or unpinning restyles the panel in place (see the return below). Re-read the hold
  // from the DOM then, in case the change itself moved the panel under a still pointer.
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => resync(panelRef.current), [overlay, resync]);
  // Faded, it (and its backdrop) must let clicks through to the page.
  const fade = overlay ? `${FADE} ${chrome.visible ? "" : "pointer-events-none opacity-0"}` : "";
  const { sidebarPinned, set } = useReaderSettings();
  const [tab, setTab] = useState<SidebarTab>("chapters");
  const [searchOpen, setSearchOpen] = useState(false);

  // Escape closes an overlay sidebar (unless a dialog, e.g. book info, is open and handles it).
  const { close } = sidebar;
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[role=dialog]")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay, close]);

  const jump = (target: { charOffset: number } | { cfi: string }): Promise<void> => {
    const done = jumpTo(target);
    if (overlay) sidebar.close();
    return done;
  };
  // List jumps have no UI of their own for a failure (search reports its own), so report here.
  const jumpReporting = (target: { charOffset: number } | { cfi: string }): void => {
    jump(target).catch((e: unknown) => {
      console.error("Sidebar jump failed", e);
      toast.error("Couldn't go there");
    });
  };

  const panel = (
    <aside
      ref={panelRef}
      data-testid="sidebar"
      data-autohide={overlay ? "" : undefined}
      aria-label="Book sidebar"
      style={{ width: SIDEBAR_WIDTH }}
      {...engagement}
      className={`flex h-full shrink-0 flex-col border-r border-border/60 bg-sidebar text-sidebar-foreground ${
        overlay ? "fixed inset-y-0 left-0 z-40 max-w-[85vw] shadow-xl" : "relative"
      } ${fade}`}
    >
      <div className="flex items-center justify-between px-2 pt-2">
        <button type="button" aria-label="Hide sidebar" title="Hide sidebar" onClick={sidebar.close} className={iconButton}>
          <PanelLeftClose className="size-4.5" />
        </button>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Search"
            title="Search"
            aria-pressed={searchOpen}
            onClick={() => setSearchOpen((v) => !v)}
            className={iconButton}
          >
            <Search className="size-4.5" />
          </button>
          <button
            type="button"
            aria-label="Pin sidebar"
            title={sidebarPinned ? "Unpin sidebar" : "Pin sidebar"}
            aria-pressed={sidebarPinned}
            onClick={() => set({ sidebarPinned: !sidebarPinned })}
            className={iconButton}
          >
            <Pin className="size-4.5" />
          </button>
        </div>
      </div>

      {searchOpen ? (
        // A pinned sidebar stays open after a result click; `jump` closes an overlay one.
        <SearchPanel onJump={jump} />
      ) : (
        <>
          <BookHeader book={book} />
          <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
            {tab === "chapters" && <ChapterList onJump={(charOffset) => jumpReporting({ charOffset })} />}
            {tab === "highlights" && <HighlightList onJump={jumpReporting} empty={<EmptyPanel>No highlights yet</EmptyPanel>} />}
            {tab === "bookmarks" && <BookmarkList onJump={jumpReporting} empty={<EmptyPanel>No bookmarks yet</EmptyPanel>} />}
          </div>
        </>
      )}

      <SidebarTabs
        active={tab}
        onChange={(t) => {
          setTab(t);
          setSearchOpen(false);
        }}
      />
    </aside>
  );

  // One tree shape for both modes (the backdrop is the only conditional part), so pinning or
  // unpinning keeps the same <aside> node. A remount would drop the focused pin button without
  // a blur, and the pointer without a pointerleave, leaving the "sidebar" hold stuck on.
  return (
    <>
      {overlay && (
        <button
          type="button"
          data-testid="sidebar-backdrop"
          aria-label="Close sidebar"
          tabIndex={-1}
          onClick={sidebar.close}
          className={`fixed inset-0 z-30 cursor-default ${BACKDROP_TINT} ${fade}`}
        />
      )}
      {panel}
    </>
  );
}

function EmptyPanel({ children }: { children: string }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
