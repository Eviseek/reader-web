"use client";

import { Bookmark, List, Pencil } from "lucide-react";
import type { ComponentType } from "react";

export type SidebarTab = "chapters" | "highlights" | "bookmarks";

const TABS: { id: SidebarTab; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { id: "chapters", label: "Chapters", Icon: List },
  { id: "highlights", label: "Highlights", Icon: Pencil },
  { id: "bookmarks", label: "Bookmarks", Icon: Bookmark },
];

/**
 * The list / pencil / bookmark icons at the bottom of the sidebar; the active one is shaded.
 * `touch` makes them 44 px tall (the mobile contents view).
 */
export function SidebarTabs({
  active,
  onChange,
  touch = false,
}: {
  active: SidebarTab;
  onChange: (tab: SidebarTab) => void;
  touch?: boolean;
}) {
  return (
    <div role="tablist" aria-label="Sidebar sections" className="flex items-center justify-around border-t border-border/60 p-1.5">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={active === id}
          aria-label={label}
          title={label}
          onClick={() => onChange(id)}
          className={`flex ${touch ? "h-11 w-16" : "h-8 w-14"} items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-selected:bg-muted aria-selected:text-foreground dark:aria-selected:bg-white/10`}
        >
          <Icon className="size-4.5" />
        </button>
      ))}
    </div>
  );
}
