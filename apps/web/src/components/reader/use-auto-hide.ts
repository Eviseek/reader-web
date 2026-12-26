"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { AUTO_HIDE_DELAY_MS, IdleChrome } from "@/lib/reader/idle-chrome";
import { useReaderContext } from "./reader-context";

/**
 * The reader's chrome visibility (#8): `IdleChrome` wrapped for React. `poke`, `hold`, `hideNow`,
 * `show` and `toggle` are stable. Pinned sidebar, or a phone → `enabled` false → visible until
 * `hideNow` (mobile ✕) or `toggle` (a middle tap on a phone, #22).
 */
export function useAutoHide(enabled: boolean): {
  visible: boolean;
  poke(): void;
  hold(reason: string, on: boolean): void;
  hideNow(): void;
  show(): void;
  toggle(): void;
} {
  const [visible, setVisible] = useState(true);
  const ref = useRef<IdleChrome | null>(null);
  // Created on first use, not in this hook's effect: children's effects (menu holds) run before
  // the parent's, and Strict Mode disposes and re-runs effects, so either may come first.
  const get = useCallback(() => (ref.current ??= new IdleChrome(AUTO_HIDE_DELAY_MS, setVisible)), []);

  useEffect(() => {
    get().setEnabled(enabled);
  }, [get, enabled]);
  useEffect(
    () => () => {
      ref.current?.dispose();
      ref.current = null;
      setVisible(true); // a fresh instance (Strict Mode remount) starts visible
    },
    [],
  );

  const poke = useCallback(() => get().poke(), [get]);
  const hold = useCallback((reason: string, on: boolean) => get().hold(reason, on), [get]);
  const hideNow = useCallback(() => get().hideNow(), [get]);
  const show = useCallback(() => get().show(), [get]);
  const toggle = useCallback(() => get().toggle(), [get]);
  return useMemo(() => ({ visible, poke, hold, hideNow, show, toggle }), [visible, poke, hold, hideNow, show, toggle]);
}

/** Holds the chrome while `on` (e.g. a menu is open), and lets go on unmount. */
export function useChromeHold(reason: string, on: boolean): void {
  const { hold } = useReaderContext().chrome;
  useEffect(() => {
    if (!on) return;
    hold(reason, true);
    return () => hold(reason, false);
  }, [hold, reason, on]);
}

/**
 * Handlers that report whether the pointer, or keyboard focus, is inside an element. Focus
 * counts only when it is `:focus-visible` (Tab, arrow keys): a button clicked with the mouse
 * keeps focus, and that must not keep the bars up after the pointer has left.
 */
export function useEngagement(onChange: (engaged: boolean) => void) {
  const pointer = useRef(false);
  const focus = useRef(false);
  const engaged = useRef(false);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  }, [onChange]);
  const update = useCallback(() => {
    const now = pointer.current || focus.current;
    if (now === engaged.current) return;
    engaged.current = now;
    report.current(now);
  }, []);
  // Let go if the element unmounts while engaged (no pointerleave/focusout then).
  useEffect(
    () => () => {
      if (engaged.current) report.current(false);
    },
    [],
  );

  /**
   * Re-reads the state from the DOM, for when the element may have changed without events
   * (e.g. re-laid out under a still pointer, or focus moved by a re-render): pointer = `:hover`,
   * focus = it holds the focused element and that is `:focus-visible`.
   */
  const resync = useCallback(
    (el: Element | null) => {
      const active = document.activeElement;
      pointer.current = !!el?.matches(":hover");
      focus.current = !!el && !!active && el.contains(active) && active.matches(":focus-visible");
      update();
    },
    [update],
  );

  return {
    resync,
    onPointerEnter: useCallback(() => {
      pointer.current = true;
      update();
    }, [update]),
    onPointerLeave: useCallback(() => {
      pointer.current = false;
      update();
    }, [update]),
    onFocus: useCallback(
      (e: FocusEvent) => {
        focus.current = e.target instanceof Element && e.target.matches(":focus-visible");
        update();
      },
      [update],
    ),
    onBlur: useCallback(
      (e: FocusEvent) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return; // onFocus follows
        focus.current = false;
        update();
      },
      [update],
    ),
  };
}
