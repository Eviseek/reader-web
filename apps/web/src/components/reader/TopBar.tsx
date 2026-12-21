"use client";

import Link from "next/link";
import { ArrowLeft, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LayoutControls } from "./LayoutControls";
import { useReaderContext } from "./reader-context";

/** ☰, ← Library, title | [bookmark][select mode] | 1/2 pages | A− % A+ | Aa */
export function TopBar() {
  const { book } = useReaderContext();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-2 sm:px-3">
      {/* Task 9 wires this to the sidebar. */}
      <Button variant="ghost" size="icon" aria-label="Toggle sidebar">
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

      {/* Icon group: the bookmark button (Task 11) and the select-mode menu (Task 10) go here. */}
      <div data-slot="reader-actions" className="flex items-center gap-0.5" />

      <LayoutControls />

      {/* Task 8 turns this into the font/theme menu. */}
      <Button variant="ghost" size="icon" aria-label="Appearance" className="font-serif text-sm">
        Aa
      </Button>
    </header>
  );
}
