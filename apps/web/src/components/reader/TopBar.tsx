"use client";

import Link from "next/link";
import { ArrowLeft, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppearanceMenu } from "./AppearanceMenu";
import { LayoutControls } from "./LayoutControls";
import { SelectModeMenu } from "./SelectModeMenu";
import { useReaderContext } from "./reader-context";

/** ☰, ← Library, title | [bookmark][select mode] | 1/2 pages | A− % A+ | Aa */
export function TopBar() {
  const { book, sidebar } = useReaderContext();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-2 sm:px-3">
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

      {/* Icon group: the bookmark button (Task 11) goes left of the select-mode menu. */}
      <div data-slot="reader-actions" className="flex items-center gap-0.5">
        <SelectModeMenu />
      </div>

      <LayoutControls />

      <AppearanceMenu />
    </header>
  );
}
