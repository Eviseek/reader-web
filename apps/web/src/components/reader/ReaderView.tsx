"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import type { Book, Locator, ReadingProgress } from "@reader/shared";
import { createReader, type Appearance, type Reader, type RelocateEvent } from "@/lib/reader/reader";
import { pageTurnFor } from "@/lib/reader/page-keys";
import { tapAction } from "@/lib/reader/tap-zones";
import { importErrorMessage } from "@/lib/reader/import-messages";
import { useBookmarks } from "@/lib/reader/use-bookmarks";
import { useHighlights } from "@/lib/reader/use-highlights";
import { StorageQuotaError, StorageUnavailableError, type LibraryStore } from "@/lib/store/library-store";
import { useLibraryStore } from "@/lib/store/store-context";
import { useReaderSettings, useSettingsHydrated } from "@/lib/settings";
import { MobileContents } from "@/components/sidebar/MobileContents";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { jumpMoved, nextReturnPoint, type ReturnPoint } from "@/lib/reader/go-back";
import { BottomBar } from "./BottomBar";
import { GoBackPill } from "./GoBackPill";
import { MobileBottomBar, type MobilePanel } from "./MobileBottomBar";
import { MobileTopBar } from "./MobileTopBar";
import { PageBookmarkMarker } from "./PageBookmarkMarker";
import { ReaderContext, type ReaderContextValue } from "./reader-context";
import { TopBar } from "./TopBar";
import { useAutoHide } from "./use-auto-hide";
import { usePresence } from "./use-presence";
import { CHROME_MOTION_MS } from "./chrome-styles";

/** Two pages only when the reading area is at least this wide (global constraints). */
export const TWO_PAGE_MIN_WIDTH = 900;
/** Progress is written this long after the last page turn. */
const SAVE_DELAY_MS = 500;

type Loaded = { book: Book; file: Blob; progress?: ReadingProgress };
type LoadState = { status: "loading" } | { status: "not-found" } | { status: "error"; message: string } | ({ status: "ready" } & Loaded);

function loadErrorMessage(e: unknown): string {
  if (e instanceof StorageUnavailableError || e instanceof StorageQuotaError) return importErrorMessage(e);
  return "Couldn't open this book.";
}

/** Loads the book from the library store, then shows the reader (or a not-found / error state). */
export function ReaderView({ bookId }: { bookId: string }) {
  const store = useLibraryStore();
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const book = await store.getBook(bookId);
      // getBook also returns soft-deleted rows; for the reader those are gone.
      if (!book || book.deletedAt) return { status: "not-found" } as const;
      const [file, progress] = await Promise.all([store.getBookFile(bookId), store.getProgress(bookId)]);
      if (!file) return { status: "not-found" } as const;
      return { status: "ready", book, file, progress } as const;
    })()
      .catch((e: unknown): LoadState => {
        console.error("Failed to load book", e);
        return { status: "error", message: loadErrorMessage(e) };
      })
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [store, bookId]);

  switch (state.status) {
    case "loading":
      return <Centered>Loading…</Centered>;
    case "not-found":
      return <Centered title="Book not found">It may have been deleted from your library.</Centered>;
    case "error":
      return <Centered title={state.message} alert />;
    case "ready":
      return <ReaderScreen book={state.book} file={state.file} progress={state.progress} store={store} />;
  }
}

function Centered({ title, children, alert }: { title?: string; children?: ReactNode; alert?: boolean }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
      {title && (
        <h1 role={alert ? "alert" : undefined} className={`font-serif text-2xl ${alert ? "text-destructive" : ""}`}>
          {title}
        </h1>
      )}
      {children && <p className="text-muted-foreground">{children}</p>}
      {title && (
        <Link href="/" className="mt-2 text-sm underline underline-offset-4 hover:text-foreground">
          ← Back to Library
        </Link>
      )}
    </main>
  );
}

/** Below this viewport width the reader uses the mobile layout (#19–#23): its own bars, no sidebar. */
const NARROW_QUERY = "(max-width: 767px)";
const subscribeNarrow = (cb: () => void) => {
  const mq = window.matchMedia(NARROW_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
function useIsNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW_QUERY).matches, () => false);
}

/** Width of an element, kept current with ResizeObserver; null until first measured. */
function useWidth(ref: React.RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** Saves the position 500 ms after the last relocate, and at once when leaving the page. */
function useProgressSaver(store: LibraryStore, bookId: string) {
  const pending = useRef<ReadingProgress | null>(null);
  const warned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (p) {
      store.putProgress(p).catch((e: unknown) => {
        console.error("Failed to save reading position", e);
        // Once per session: a failing store would otherwise toast on every page turn.
        if (!warned.current) {
          warned.current = true;
          toast.error("Couldn't save your place.");
        }
      });
    }
  }, [store]);

  const schedule = useCallback(
    (e: RelocateEvent) => {
      pending.current = { bookId, locator: e.locator, charOffset: e.charOffset, updatedAt: new Date().toISOString() };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [bookId, flush],
  );

  useEffect(() => {
    // pagehide (not unload/beforeunload) also fires for tab close and the back-forward cache.
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush(); // unmount, e.g. client-side navigation back to the library
    };
  }, [flush]);

  return schedule;
}

/** Instant Copy: copies the selected text; the toast says whether it worked (Review Focus 4). */
async function copySelection(text: string): Promise<void> {
  try {
    // navigator.clipboard is missing outside secure contexts; that throws here too.
    await navigator.clipboard.writeText(text);
    toast("Copied", { duration: 1500 });
  } catch {
    // Denied permission or no clipboard API: an expected outcome, reported by the toast.
    toast.error("Couldn't copy");
  }
}

function ReaderScreen({ book, file, progress, store }: Loaded & { store: LibraryStore }) {
  const settingsReady = useSettingsHydrated();
  const { pages, textSize, font, selectMode, sidebarOpen, sidebarPinned, set: setSettings } = useReaderSettings();
  const narrow = useIsNarrow();
  const sidebarOverlay = narrow || !sidebarPinned;
  // On a phone there is no sidebar (the contents view replaces it); the saved value is kept for
  // wider screens.
  const sidebarShown = !narrow && sidebarOpen;
  const toggleSidebar = useCallback(() => setSettings({ sidebarOpen: !sidebarOpen }), [sidebarOpen, setSettings]);
  const closeSidebar = useCallback(() => setSettings({ sidebarOpen: false }), [setSettings]);
  // The phone's open bottom-bar panel and full-page contents view: at most one of them is open.
  const [mobilePanel, setMobilePanel] = useState<MobilePanel | null>(null);
  const [contentsOpen, setContentsOpen] = useState(false);
  const contentsButtonRef = useRef<HTMLButtonElement>(null);
  const openMobilePanel = useCallback((p: MobilePanel | null) => {
    setContentsOpen(false);
    setMobilePanel(p);
  }, []);
  const openContents = useCallback(() => {
    setMobilePanel(null);
    setContentsOpen(true);
  }, []);
  const closeContents = useCallback(() => setContentsOpen(false), []);
  // Review Focus 1: crossing 768 px (a rotation, a resize) closes them, so nothing is left open
  // and unreachable on the other side, or reopens on coming back. Adjusted during render, so no
  // frame shows the other layout with a stale panel.
  const [wasNarrow, setWasNarrow] = useState(narrow);
  if (narrow !== wasNarrow) {
    setWasNarrow(narrow);
    setMobilePanel(null);
    setContentsOpen(false);
  }
  // #18: an overlay sidebar stays mounted while it slides out. Gated on settingsReady, or a
  // sidebar saved as closed would "leave" (slide out) when the saved settings arrive.
  const sidebarPresence = usePresence(settingsReady && sidebarShown, CHROME_MOTION_MS);
  // "system" is resolved to light/dark by next-themes; undefined until it has read the page.
  const { resolvedTheme } = useTheme();
  const bookRef = useRef<HTMLDivElement>(null);
  // The 900 px rule is about the book area itself.
  const areaWidth = useWidth(bookRef);
  const [reader, setReader] = useState<Reader | null>(null);
  const [relocate, setRelocate] = useState<RelocateEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saveProgress = useProgressSaver(store, book.id);
  const { highlights, applySelection } = useHighlights(book.id, reader);
  const { bookmarks, toggleBookmark: toggleBookmarkAt, removeBookmark } = useBookmarks(book.id, book.pageMap);
  const toggleBookmark = useCallback(() => toggleBookmarkAt(relocate), [toggleBookmarkAt, relocate]);

  // What releasing a selection does: copy or highlight (the select-mode buttons), then deselect.
  const selectModeRef = useRef(selectMode);
  useEffect(() => {
    selectModeRef.current = selectMode;
  }, [selectMode]);
  useEffect(() => {
    if (!reader) return;
    return reader.on("selection", (e) => {
      const action = selectModeRef.current === "copy" ? copySelection(e.text) : applySelection(e);
      void action.finally(() => reader.clearSelection());
    });
  }, [reader, applySelection]);

  // The user's choice is kept as set; narrow reading areas still get one page.
  const effectivePages: 1 | 2 = pages === 2 && (areaWidth ?? 0) >= TWO_PAGE_MIN_WIDTH ? 2 : 1;
  const layout = useMemo(() => ({ pages: effectivePages, textSize }), [effectivePages, textSize]);
  const layoutRef = useRef(layout);
  /** The layout the reader currently has, so it is only re-laid out on a real change. */
  const appliedLayout = useRef<typeof layout | null>(null);
  useEffect(() => {
    layoutRef.current = layout;
    const applied = appliedLayout.current;
    if (!reader || (applied?.pages === layout.pages && applied.textSize === layout.textSize)) return;
    appliedLayout.current = layout;
    reader.setLayout(layout);
  }, [reader, layout]);

  const appearance = useMemo<Appearance | null>(
    () => (resolvedTheme === undefined ? null : { theme: resolvedTheme === "dark" ? "dark" : "light", font }),
    [resolvedTheme, font],
  );
  const appearanceRef = useRef(appearance);
  useEffect(() => {
    appearanceRef.current = appearance;
    if (reader && appearance) reader.setAppearance(appearance);
  }, [reader, appearance]);

  // Open once the saved settings, the theme and the area width are known, so the first page is
  // laid out and colored right (no light page flipping to dark).
  const canOpen = settingsReady && areaWidth !== null && appearance !== null;
  useEffect(() => {
    if (!canOpen) return;
    let cancelled = false;
    let r: Reader | null = null;
    let unsubscribe = () => {};
    (async () => {
      r = await createReader();
      if (cancelled || !bookRef.current) return;
      r.mount(bookRef.current);
      r.setLayout(layoutRef.current);
      if (appearanceRef.current) r.setAppearance(appearanceRef.current);
      appliedLayout.current = layoutRef.current;
      await r.open(file, book.pageMap);
      if (cancelled) return;
      unsubscribe = r.on("relocate", (e) => {
        setRelocate(e);
        saveProgress(e);
      });
      setReader(r);
      // open() doesn't show a page: go to the saved position, or the start.
      await r.goTo(progress?.locator ?? { charOffset: 0 });
    })().catch((e: unknown) => {
      if (cancelled) return;
      console.error("Failed to open book", e);
      setError("Couldn't open this book. The file may be damaged.");
    });
    return () => {
      cancelled = true;
      unsubscribe();
      r?.close();
      setReader(null);
    };
    // Re-open only for a different book; layout changes go through setLayout above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canOpen, book.id]);

  const next = useCallback(() => void reader?.next().catch(console.error), [reader]);
  const prev = useCallback(() => void reader?.prev().catch(console.error), [reader]);
  const focusBook = useCallback(() => bookRef.current?.focus({ preventScroll: true }), []);

  // "Go back": the point to return to, and whether its pill is up. The point lives in a ref (it
  // is read inside jump, never rendered); `pillKey` restarts the pill's timer on every jump.
  const returnPoint = useRef<ReturnPoint | null>(null);
  const [pillKey, setPillKey] = useState<number | null>(null);
  const pillVisible = useRef(false);
  const hidePill = useCallback(() => {
    pillVisible.current = false;
    returnPoint.current = null;
    setPillKey(null);
  }, []);
  // The latest position, readable synchronously (the relocate state is stale inside jump).
  const latest = useRef<RelocateEvent | null>(null);
  useEffect(() => {
    if (!reader) return;
    return reader.on("relocate", (e) => {
      latest.current = e;
    });
  }, [reader]);

  const jump = useCallback(
    async (target: Locator | { charOffset: number } | { cfi: string }, { focusBook = true }: { focusBook?: boolean } = {}) => {
      if (!reader) return;
      const before = latest.current;
      await reader.goTo(target); // a failure propagates: no pill, the caller shows its toast
      // Review Focus 1: leave the clicked control, so Space turns the page.
      if (focusBook) bookRef.current?.focus({ preventScroll: true });
      // #21: no Go back pill on a phone.
      if (narrow) return;
      // goTo can resolve without moving (foliate drops it while locked). Count a jump only if the
      // position changed, judged by the relocate event, so a no-op shows no pill.
      const after = latest.current;
      if (!before || !after || !jumpMoved(before, after)) return;
      returnPoint.current = nextReturnPoint(returnPoint.current, pillVisible.current, before);
      pillVisible.current = true;
      setPillKey((k) => (k ?? 0) + 1);
    },
    [reader, narrow],
  );

  const dismissPill = useCallback(
    (hadFocus: boolean) => {
      hidePill();
      if (hadFocus) focusBook(); // not <body>: Space then turns the page
    },
    [hidePill, focusBook],
  );

  const goBack = useCallback(() => {
    const point = returnPoint.current;
    hidePill();
    // Straight to the reader, not through jump: going back must not offer "Go back" again.
    if (point) reader?.goTo(point.locator).catch(() => toast.error("Couldn't go back."));
    bookRef.current?.focus({ preventScroll: true });
  }, [reader, hidePill]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const turn = pageTurnFor(e);
      if (!turn) return;
      (turn === "next" ? next : prev)();
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  // #8: the bars (and an overlay sidebar) hide 3 s after the pointer leaves them, unless pinned.
  // Only the bar zones poke it; page-turn keys and the pointer over the page don't. Never on a
  // phone (owner decision 0): there the bars change only through taps (below) and ✕.
  const chrome = useAutoHide(!sidebarPinned && !narrow);
  // An open panel goes with the bars when they hide (the ✕), and doesn't come back with them.
  if (!chrome.visible && mobilePanel !== null) setMobilePanel(null);
  // Review Focus 1: the phone's ✕ hides the bars even while auto-hide is off (sidebar pinned),
  // and only a bar-zone poke brings them back. Crossing 768 px (a rotation, a resize) shows them
  // again, so the other layout never starts with its bars hidden. It also drops the Go back pill
  // and its return point: the phone has no pill (#21), and one kept through a round trip would
  // come back on desktop with a fresh 5 s and an old place to go back to.
  const { poke } = chrome;
  const lastNarrow = useRef(narrow);
  useEffect(() => {
    if (lastNarrow.current === narrow) return;
    lastNarrow.current = narrow;
    poke();
    hidePill();
  }, [narrow, poke, hidePill]);

  // #22, phone only: a tap on the left 30 % of the page goes back, on the right 30 % forward
  // (through reader.prev/next, which serialize turns), and in the middle toggles the bars. An
  // open panel closes with the bars (as the check after useAutoHide would do anyway). Desktop
  // ignores taps: a click in the book there does nothing, as before.
  const { toggle: toggleChrome } = chrome;
  useEffect(() => {
    if (!reader || !narrow) return;
    return reader.on("tap", (e) => {
      const action = tapAction(e.x);
      if (action === "prev") prev();
      else if (action === "next") next();
      else {
        setMobilePanel(null);
        toggleChrome();
      }
    });
  }, [reader, narrow, prev, next, toggleChrome]);

  // When the chrome hides, a mouse-clicked button in a bar or the overlay sidebar still has
  // focus (Chrome and Firefox keep it), and Space would press that invisible button again.
  // Hand focus to the book instead. Keyboard focus (:focus-visible) is left alone: it holds
  // the bars up anyway, so this only happens to focus the user didn't see.
  useEffect(() => {
    if (chrome.visible) return;
    const active = document.activeElement;
    if (active?.closest("[data-autohide]") && !active.matches(":focus-visible")) focusBook();
  }, [chrome.visible, focusBook]);

  const value = useMemo<ReaderContextValue>(
    () => ({
      book,
      reader,
      relocate,
      highlights,
      bookmarks,
      jump,
      toggleBookmark,
      removeBookmark,
      next,
      prev,
      focusBook,
      sidebar: { open: sidebarShown, toggle: toggleSidebar, close: closeSidebar, overlay: sidebarOverlay, leaving: sidebarOverlay && sidebarPresence.leaving },
      chrome,
      narrow,
    }),
    [
      book,
      reader,
      relocate,
      highlights,
      bookmarks,
      jump,
      next,
      prev,
      focusBook,
      toggleBookmark,
      removeBookmark,
      sidebarShown,
      toggleSidebar,
      closeSidebar,
      sidebarOverlay,
      sidebarPresence.leaving,
      chrome,
      narrow,
    ],
  );

  return (
    <ReaderContext.Provider value={value}>
      <div className="flex h-dvh bg-reading">
        {/* Not before the saved settings are read, or a hidden sidebar would flash open. An overlay
            sidebar slides in and out (#18); a pinned one appears and goes at once, because animating
            the width it takes from the book would re-paginate the book on every frame. */}
        {/* On a phone (narrow) there is no sidebar: ☰ opens the full-page contents view instead. */}
        {narrow
          ? null
          : sidebarOverlay
            ? sidebarPresence.mounted && <Sidebar overlay leaving={sidebarPresence.leaving} />
            : settingsReady && sidebarShown && <Sidebar overlay={false} />}
        <div className="flex min-w-0 flex-1 flex-col">
          {narrow ? <MobileTopBar /> : <TopBar />}
          <main className="@container relative min-h-0 flex-1">
            {/* tabIndex -1: focusable by jump(), not a Tab stop. */}
            <div ref={bookRef} data-testid="book-area" tabIndex={-1} className="absolute inset-0 outline-none" />
            <PageBookmarkMarker />
            {!narrow && pillKey !== null && <GoBackPill key={pillKey} onGoBack={goBack} onDismiss={dismissPill} />}
            {!reader && !error && (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Opening…</p>
            )}
            {error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-reading">
                <p role="alert" className="font-serif text-xl text-destructive">
                  {error}
                </p>
                <Link href="/" className="text-sm underline underline-offset-4">
                  ← Back to Library
                </Link>
              </div>
            )}
          </main>
          {narrow ? (
            <MobileBottomBar
              panel={mobilePanel}
              onPanel={openMobilePanel}
              contentsOpen={contentsOpen}
              onContents={openContents}
              contentsButtonRef={contentsButtonRef}
            />
          ) : (
            <BottomBar />
          )}
        </div>
        {narrow && <MobileContents open={contentsOpen} onClose={closeContents} returnFocus={contentsButtonRef} />}
      </div>
    </ReaderContext.Provider>
  );
}
