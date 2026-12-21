"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, Search, XCircle } from "lucide-react";
import type { SearchGroup } from "@/lib/reader/reader";
import { useSearch } from "@/lib/reader/use-search";
import { useReaderContext } from "../reader/reader-context";

const MATCH = "font-bold text-[#c93c37] dark:text-[#e5534b]";

/**
 * The search view, shown instead of the book header and the tab content while search is open.
 * Its search state lives here, so closing search (unmounting) runs `clearSearch()`. `touch` makes
 * the field, its buttons, the options and the results at least 44 px tall (mobile).
 */
export function SearchPanel({ onJump, touch = false }: { onJump: (target: { cfi: string }) => Promise<void>; touch?: boolean }) {
  const { reader } = useReaderContext();
  const search = useSearch(reader);
  return (
    <div className="flex min-h-0 flex-1 flex-col pt-2">
      <SearchField search={search} touch={touch} />
      <div role="tabpanel" aria-label="Search results" className="min-h-0 flex-1 overflow-y-auto">
        <SearchResults search={search} touch={touch} onJump={(cfi) => onJump({ cfi })} />
      </div>
    </div>
  );
}

function SearchField({ search, touch }: { search: ReturnType<typeof useSearch>; touch: boolean }) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const { query, setQuery, options, setOptions } = search;
  return (
    <div className="px-3 pb-2">
      <div // With `touch` the field is 44 px tall and its two buttons fill that height (44×44).
        className={`flex items-center gap-1.5 rounded-lg bg-muted ${touch ? "h-11 pl-2" : "px-2 py-1.5"} dark:bg-white/10`}>
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="text"
          autoFocus
          role="searchbox"
          aria-label="Search in book"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`min-w-0 flex-1 ${touch ? "self-stretch " : ""}bg-transparent text-sm outline-none placeholder:text-muted-foreground`}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => setQuery("")}
            className={`flex ${touch ? "size-11 items-center justify-center " : ""}shrink-0 rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50`}
          >
            <XCircle className="size-4" />
          </button>
        )}
        <button
          type="button"
          aria-label="Search options"
          title="Search options"
          aria-expanded={optionsOpen}
          onClick={() => setOptionsOpen((v) => !v)}
          className={`flex ${touch ? "size-11 items-center justify-center " : ""}shrink-0 rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50`}
        >
          <ChevronDown className={`size-4 transition-transform ${optionsOpen ? "rotate-180" : ""}`} />
        </button>
      </div>
      {optionsOpen && (
        <div className="flex flex-col gap-1 px-1 pt-2 text-sm">
          <label className={`flex ${touch ? "min-h-11 " : ""}items-center gap-2`}>
            <input
              type="checkbox"
              checked={options.matchCase}
              onChange={(e) => setOptions({ ...options, matchCase: e.target.checked })}
            />
            Match case
          </label>
          <label className={`flex ${touch ? "min-h-11 " : ""}items-center gap-2`}>
            <input
              type="checkbox"
              checked={options.wholeWords}
              onChange={(e) => setOptions({ ...options, wholeWords: e.target.checked })}
            />
            Whole words
          </label>
        </div>
      )}
    </div>
  );
}

/** Streaming results, grouped under collapsible chapter headings. */
function SearchResults({
  search,
  onJump,
  touch,
}: {
  search: ReturnType<typeof useSearch>;
  onJump: (cfi: string) => Promise<void>;
  touch: boolean;
}) {
  const { reader } = useReaderContext();
  const { query, groups, running, done, error } = search;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [lastClicked, setLastClicked] = useState<string | null>(null);
  // A new query starts with every group expanded (adjusting state during render, per React docs).
  const [collapsedFor, setCollapsedFor] = useState(query);
  if (collapsedFor !== query) {
    setCollapsedFor(query);
    setCollapsed(new Set());
  }

  if (!query.trim()) return null;

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const click = (cfi: string) => {
    setLastClicked(cfi);
    // Flash only once the page has turned; a failed jump is reported, not swallowed.
    onJump(cfi).then(
      () => reader?.flash(cfi),
      () => toast.error("Couldn't open that result"),
    );
  };

  return (
    <div data-testid="search-results" className="flex flex-col gap-1 px-2 pb-2">
      {groups.map((g: SearchGroup, gi) => {
        const id = `${gi}:${g.href}`;
        const open = !collapsed.has(id);
        const Chevron = open ? ChevronDown : ChevronRight;
        return (
          <section key={id} data-testid="search-group">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => toggle(id)}
              className={`flex w-full ${touch ? "min-h-11 " : ""}items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-white/5`}
            >
              <Chevron className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 break-words">{g.label}</span>
              <span data-testid="search-count" className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {g.matches.length}
              </span>
            </button>
            {open && (
              <ul className="flex flex-col gap-1.5 pt-1 pb-1">
                {g.matches.map((m) => (
                  <li key={m.cfi}>
                    <button
                      type="button"
                      data-testid="search-card"
                      data-selected={lastClicked === m.cfi || undefined}
                      onClick={() => click(m.cfi)}
                      className={`w-full ${touch ? "min-h-11 " : ""}rounded-lg bg-muted/50 px-2.5 py-2 text-left text-sm leading-snug outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-[selected]:bg-muted dark:bg-white/5 dark:hover:bg-white/10 dark:data-[selected]:bg-white/15`}
                    >
                      {/* foliate's excerpt already carries the leading and trailing ellipses */}
                      <span data-testid="search-before">{m.before}</span>
                      <b data-testid="search-match" className={MATCH}>
                        {m.match}
                      </b>
                      <span data-testid="search-after">{m.after}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {running && <p className="px-2 py-2 text-xs text-muted-foreground">Searching…</p>}
      {error && (
        <p role="alert" className="px-2 py-2 text-sm text-muted-foreground">
          Search failed: {error}
        </p>
      )}
      {done && groups.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted-foreground">No matches</p>}
    </div>
  );
}
