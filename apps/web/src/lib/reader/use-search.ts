"use client";

import { useCallback, useEffect, useState } from "react";
import type { Reader, SearchGroup, SearchOptions } from "./reader";

export const SEARCH_DEBOUNCE_MS = 300;

export type SearchState = {
  query: string;
  setQuery(q: string): void;
  options: SearchOptions;
  setOptions(o: SearchOptions): void;
  /** Groups found so far for the current query, in book order. */
  groups: SearchGroup[];
  /** True while a search is streaming results. */
  running: boolean;
  /** True once the search for the current query and options has finished without an error. */
  done: boolean;
  /** A message when the search failed, else null. */
  error: string | null;
};

type Run = { key: string; groups: SearchGroup[]; running: boolean; done: boolean; error: string | null };
const IDLE: Run = { key: "", groups: [], running: false, done: false, error: null };

const keyOf = (query: string, o: SearchOptions) => JSON.stringify([query.trim(), o.matchCase, o.wholeWords]);

/**
 * In-book search. Waits 300 ms after the last keystroke (or option change), then streams
 * groups from `reader.search`. A newer search aborts the older one (checked between groups,
 * on top of the Reader's own generation counter), so stale groups never reach the state.
 * Unmounting, or clearing the query, calls `reader.clearSearch()`.
 */
export function useSearch(reader: Reader | null): SearchState {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<SearchOptions>({ matchCase: false, wholeWords: false });
  const [run, setRun] = useState<Run>(IDLE);

  const { matchCase, wholeWords } = options;
  useEffect(() => {
    const q = query.trim();
    if (!reader) return;
    if (!q) {
      reader.clearSearch();
      return;
    }
    const key = keyOf(q, { matchCase, wholeWords });
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setRun({ key, groups: [], running: true, done: false, error: null });
      let error: string | null = null;
      try {
        for await (const group of reader.search(q, { matchCase, wholeWords })) {
          if (ctrl.signal.aborted) break; // leaving the loop stops the iterator
          setRun((r) => (r.key === key ? { ...r, groups: [...r.groups, group] } : r));
        }
      } catch (e) {
        error = e instanceof Error && e.message ? e.message : "Search failed";
      } finally {
        // Always end `running`, whatever happened. An aborted run belongs to a newer
        // search (or to an unmounted panel), so it must not touch the state.
        if (!ctrl.signal.aborted) {
          setRun((r) => (r.key === key ? { ...r, running: false, done: error === null, error } : r));
        }
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      // The aborted run can't report back, so make sure it doesn't leave `running` stuck.
      setRun((r) => (r.key === key && r.running ? { ...r, running: false } : r));
    };
  }, [reader, query, matchCase, wholeWords]);

  // Closing the search panel (unmount) removes the outlines from the page.
  useEffect(() => () => reader?.clearSearch(), [reader]);

  const current = run.key === keyOf(query, options);
  // Results of an older query or options are never shown (they'd be stale during the debounce).
  const shown = current && query.trim() ? run : IDLE;
  return {
    query,
    setQuery: useCallback((q: string) => setQuery(q), []),
    options,
    setOptions: useCallback((o: SearchOptions) => setOptions(o), []),
    groups: shown.groups,
    running: shown.running,
    done: shown.done,
    error: shown.error,
  };
}
