"use client";

import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { useReaderContext } from "../reader/reader-context";
import { BookHeader } from "./BookHeader";
import { BookmarkList } from "./BookmarkList";
import { ChapterList } from "./ChapterList";
import { HighlightList } from "./HighlightList";
import { SearchPanel } from "./SearchPanel";
import { SidebarTabs, type SidebarTab } from "./SidebarTabs";

export type JumpTarget = { charOffset: number } | { cfi: string };

/** A sidebar icon button: 32 px on desktop, 44 px (`touch`) in the mobile contents view. */
export const sidebarIconButton = (touch = false) =>
  `flex ${touch ? "size-11" : "size-8"} items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-muted aria-pressed:text-foreground dark:aria-pressed:bg-white/10`;

/**
 * What the desktop sidebar and the mobile contents view share: a toolbar row (`start` on the
 * left; Search, then `end`, on the right), the book header, the tab body (or the search panel)
 * and the Chapters / Highlights / Bookmarks tabs at the bottom.
 *
 * Its parent is a flex column of fixed height: the tab body takes the free space and scrolls, so
 * the tabs stay pinned at the bottom. It renders a fragment, so the desktop `<aside>` keeps its
 * own direct children (no extra wrapper).
 *
 * `onJump` goes to a position and resolves when it has landed (the caller closes itself, if it
 * does that after a jump). The lists report a failure with a toast; search reports its own.
 * `touch` gives every button and row in it a 44 px touch target (mobile, WCAG 2.5.5); without
 * it the desktop sidebar keeps its compact sizes.
 */
export function SidebarContent({
  onJump,
  start,
  end,
  touch = false,
}: {
  onJump(target: JumpTarget): Promise<void>;
  start?: ReactNode;
  end?: ReactNode;
  touch?: boolean;
}) {
  const { book } = useReaderContext();
  const [tab, setTab] = useState<SidebarTab>("chapters");
  const [searchOpen, setSearchOpen] = useState(false);

  // List jumps have no UI of their own for a failure (search reports its own), so report here.
  const jumpReporting = (target: JumpTarget): void => {
    onJump(target).catch((e: unknown) => {
      console.error("Sidebar jump failed", e);
      toast.error("Couldn't go there");
    });
  };

  return (
    <>
      <div className="flex items-center justify-between px-2 pt-2">
        {start ?? <span />}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Search"
            title="Search"
            aria-pressed={searchOpen}
            onClick={() => setSearchOpen((v) => !v)}
            className={sidebarIconButton(touch)}
          >
            <Search className="size-4.5" />
          </button>
          {end}
        </div>
      </div>

      {searchOpen ? (
        <SearchPanel onJump={onJump} touch={touch} />
      ) : (
        <>
          <BookHeader book={book} touch={touch} />
          <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
            {tab === "chapters" && <ChapterList touch={touch} onJump={(charOffset) => jumpReporting({ charOffset })} />}
            {tab === "highlights" && <HighlightList touch={touch} onJump={jumpReporting} empty={<EmptyPanel>No highlights yet</EmptyPanel>} />}
            {tab === "bookmarks" && <BookmarkList touch={touch} onJump={jumpReporting} empty={<EmptyPanel>No bookmarks yet</EmptyPanel>} />}
          </div>
        </>
      )}

      <SidebarTabs
        active={tab}
        touch={touch}
        onChange={(t) => {
          setTab(t);
          setSearchOpen(false);
        }}
      />
    </>
  );
}

function EmptyPanel({ children }: { children: string }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
