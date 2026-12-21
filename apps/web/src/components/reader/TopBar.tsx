"use client";

import Link from "next/link";
import { ArrowLeft, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tocEntryAt } from "@/lib/reader/toc";
import { AppearanceMenu } from "./AppearanceMenu";
import { BarZone } from "./BarZone";
import { BookmarkButton } from "./BookmarkButton";
import { LayoutControls } from "./LayoutControls";
import { SelectModeButtons } from "./SelectModeButtons";
import { useReaderContext } from "./reader-context";

/**
 * ☰, ← Library, title | [bookmark][select mode] | 1/2 pages | A− % A+ | Aa. While auto-hidden
 * (#8), its zone shows only the current chapter, centred.
 */
export function TopBar() {
  const { book, relocate, sidebar, chrome } = useReaderContext();
  const entry = relocate ? tocEntryAt(book.pageMap, relocate.charOffset) : undefined;

  return (
    <BarZone
      edge="top"
      visible={chrome.visible}
      dimmed={sidebar.open && sidebar.overlay}
      onActivity={chrome.poke}
      onHold={(on) => chrome.hold("zone-top", on)}
      ambient={
        <div className="flex h-full items-center justify-center px-16">
          {entry && (
            <p data-testid="ambient-chapter" className="min-w-0 truncate text-xs text-muted-foreground">
              {entry.label}
            </p>
          )}
        </div>
      }
    >
      <header data-testid="top-bar" className="flex h-12 items-center gap-2 bg-reading px-2 sm:px-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle sidebar"
          aria-pressed={sidebar.open}
          onClick={sidebar.toggle}
        >
          <Menu />
        </Button>
        <Link
          href="/"
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" />
          Library
        </Link>
        <h1 className="min-w-0 flex-1 truncate px-1 font-serif text-sm font-medium sm:text-base">{book.title}</h1>

        <div data-slot="reader-actions" className="flex items-center gap-0.5">
          <BookmarkButton />
          <SelectModeButtons />
        </div>

        <LayoutControls />

        <AppearanceMenu />
      </header>
    </BarZone>
  );
}
