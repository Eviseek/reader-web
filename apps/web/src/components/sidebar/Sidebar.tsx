"use client";

import { useEffect, useState } from "react";
import { PanelLeftClose, Pin, Search } from "lucide-react";
import { toast } from "sonner";
import { useReaderSettings } from "@/lib/settings";
import { useReaderContext } from "../reader/reader-context";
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
 * backdrop and closes it after a jump; pinned, it sits beside the page.
 */
export function Sidebar({ overlay }: { overlay: boolean }) {
  const { book, reader, sidebar } = useReaderContext();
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
    const done = reader?.goTo(target) ?? Promise.resolve();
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
      data-testid="sidebar"
      aria-label="Book sidebar"
      style={{ width: SIDEBAR_WIDTH }}
      className={`flex h-full shrink-0 flex-col border-r border-border/60 bg-card text-card-foreground dark:bg-neutral-800 ${
        overlay ? "fixed inset-y-0 left-0 z-40 max-w-[85vw] shadow-xl" : "relative"
      }`}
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

  if (!overlay) return panel;
  return (
    <>
      <button
        type="button"
        data-testid="sidebar-backdrop"
        aria-label="Close sidebar"
        tabIndex={-1}
        onClick={sidebar.close}
        className="fixed inset-0 z-30 cursor-default bg-black/30"
      />
      {panel}
    </>
  );
}

function EmptyPanel({ children }: { children: string }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
