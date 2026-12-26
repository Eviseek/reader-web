"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { PanelLeftClose, Pin } from "lucide-react";
import { useReaderSettings } from "@/lib/settings";
import { useReaderContext } from "../reader/reader-context";
import { BACKDROP_TINT, FADE, SLIDE } from "../reader/chrome-styles";
import { useEngagement } from "../reader/use-auto-hide";
import { SidebarContent, sidebarIconButton, type JumpTarget } from "./SidebarContent";

export const SIDEBAR_WIDTH = 280;

const iconButton = sidebarIconButton();

/**
 * The sidebar panel. `overlay` (unpinned, or a narrow viewport) lays it over the page with a
 * backdrop and closes it after a jump; pinned, it sits beside the page. An overlay sidebar
 * slides out with the bars when they auto-hide (#8), and stays open in the settings; it is held
 * up while the pointer or keyboard focus is inside it.
 *
 * An overlay sidebar slides in from the left when it mounts, and out when it closes or auto-hides
 * (#18). Closing, ReaderView keeps it mounted for the slide with `leaving` set: it is then `inert`
 * (no clicks, no focus), and focus inside it moves to the book, so Space turns the page.
 * A pinned sidebar never slides (see ReaderView). Its contents (book, lists, search, tabs) are
 * `SidebarContent`, shared with the mobile contents view; below 768 px this panel isn't used.
 */
export function Sidebar({ overlay, leaving = false }: { overlay: boolean; leaving?: boolean }) {
  const { jump: jumpTo, sidebar, chrome, focusBook } = useReaderContext();
  const { resync, ...engagement } = useEngagement((on) => chrome.hold("sidebar", on));
  // Pinning or unpinning restyles the panel in place (see the return below). Re-read the hold
  // from the DOM then, in case the change itself moved the panel under a still pointer.
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => resync(panelRef.current), [overlay, resync]);
  // A layout effect: it runs before the browser's focus fixup, which would otherwise blur the
  // focused control inside the now-inert panel and leave focus on <body>.
  useLayoutEffect(() => {
    if (leaving && panelRef.current?.contains(document.activeElement)) focusBook();
  }, [leaving, focusBook]);
  // Unmounting while holding focus (no `leaving` phase with reduced motion, or a close that skips
  // it): hand focus to the book. The cleanup runs before React removes the node, so focus is still
  // inside the panel when checked.
  // Runs only on unmount because focusBook is stable (useCallback with [] in ReaderView).
  useLayoutEffect(() => {
    const panel = panelRef.current;
    return () => {
      if (panel?.contains(document.activeElement)) focusBook();
    };
  }, [focusBook]);
  // Gone (leaving, or auto-hidden), the panel and its backdrop must let clicks through to the page.
  const gone = leaving || !chrome.visible;
  const hidden = "pointer-events-none opacity-0";
  const panelMotion = overlay ? `${SLIDE} starting:-translate-x-full ${gone ? `-translate-x-full ${hidden}` : ""}` : "";
  const backdropFade = `${FADE} ${gone ? hidden : ""}`;
  const { sidebarPinned, set } = useReaderSettings();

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

  // A pinned sidebar stays open after a jump; an overlay one closes.
  const jump = (target: JumpTarget): Promise<void> => {
    const done = jumpTo(target);
    if (overlay) sidebar.close();
    return done;
  };

  const panel = (
    <aside
      ref={panelRef}
      data-testid="sidebar"
      data-autohide={overlay ? "" : undefined}
      aria-label="Book sidebar"
      inert={leaving}
      style={{ width: SIDEBAR_WIDTH }}
      {...engagement}
      className={`flex h-full shrink-0 flex-col border-r border-border/60 bg-sidebar text-sidebar-foreground ${
        overlay ? "fixed inset-y-0 left-0 z-40 max-w-[85vw] shadow-xl" : "relative"
      } ${panelMotion}`}
    >
      <SidebarContent
        onJump={jump}
        start={
          <button type="button" aria-label="Hide sidebar" title="Hide sidebar" onClick={sidebar.close} className={iconButton}>
            <PanelLeftClose className="size-4.5" />
          </button>
        }
        end={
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
        }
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
          className={`fixed inset-0 z-30 cursor-default ${BACKDROP_TINT} ${backdropFade}`}
        />
      )}
      {panel}
    </>
  );
}
