"use client";

import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ReaderSettings } from "@reader/shared";

/** Global constraints: reader settings are global per device. */
export const SETTINGS_KEY = "reader-settings-v1";

export const DEFAULT_SETTINGS: ReaderSettings = {
  pages: 2,
  textSize: 100,
  font: "publisher",
  theme: "system",
  selectMode: "highlight",
  sidebarOpen: true,
  sidebarPinned: true,
};

export const TEXT_SIZE = { min: 70, max: 200, step: 10 } as const;

/** Clamps to 70–200 and snaps to the 10 % step. */
export function clampTextSize(n: number): number {
  const snapped = Math.round(n / TEXT_SIZE.step) * TEXT_SIZE.step;
  return Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, snapped));
}

export type ReaderSettingsStore = ReaderSettings & { set(p: Partial<ReaderSettings>): void };

const useSettingsStore = create<ReaderSettingsStore>()(
  persist(
    (setState) => ({
      ...DEFAULT_SETTINGS,
      set: (p) => setState(p.textSize === undefined ? p : { ...p, textSize: clampTextSize(p.textSize) }),
    }),
    {
      name: SETTINGS_KEY,
      storage: createJSONStorage(() => localStorage),
      // Only the data goes to localStorage, never the `set` function.
      partialize: ({ pages, textSize, font, theme, selectMode, sidebarOpen, sidebarPinned }): ReaderSettings => ({
        pages,
        textSize,
        font,
        theme,
        selectMode,
        sidebarOpen,
        sidebarPinned,
      }),
      // Merge over the defaults so settings added later get their default value.
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<ReaderSettings>) }),
      // localStorage only exists in the browser. Reading it during the first render would make
      // the client render differ from the server HTML (a hydration mismatch), so we rehydrate
      // from an effect instead (see useReaderSettings).
      skipHydration: true,
    },
  ),
);

/**
 * zustand leaves `persist` undefined when localStorage can't be used at all (e.g. it throws
 * in a locked-down browser). Then there is nothing to load: the defaults are final.
 */
const persistApi = () =>
  (useSettingsStore as { persist?: typeof useSettingsStore.persist }).persist;
const subscribeHydration = (cb: () => void) => persistApi()?.onFinishHydration(cb) ?? (() => {});
const isHydrated = () => persistApi()?.hasHydrated() ?? true;

/**
 * True once the saved settings have been read from localStorage. Before that the store
 * holds the defaults; wait for this before doing anything that depends on the user's
 * settings (e.g. laying out the book).
 */
export function useSettingsHydrated(): boolean {
  useEffect(() => {
    const api = persistApi();
    if (api && !api.hasHydrated()) void api.rehydrate();
  }, []);
  return useSyncExternalStore(subscribeHydration, isHydrated, () => false);
}

/** The reader settings plus `set(partial)`. Renders the defaults until hydrated. */
export function useReaderSettings(): ReaderSettingsStore {
  useSettingsHydrated();
  return useSettingsStore();
}
