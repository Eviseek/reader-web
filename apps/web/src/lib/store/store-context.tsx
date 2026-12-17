"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createLocalStore } from "./local-store";
import type { LibraryStore } from "./library-store";

// The real LocalStore is created on the first method call, which only ever
// happens in client effects and event handlers, never while rendering on the
// server. The facade itself is a stable object, so it is safe in effect deps
// and lets pages render their shell during SSR (a provider that returned null
// until mount would drop the whole page from the server render).
let clientStore: LibraryStore | undefined;
const lazyStore = new Proxy({} as LibraryStore, {
  get: (_target, method) => {
    // Guard `then` (so `await store` isn't treated as a thenable) and symbols (inspection, coercion).
    if (typeof method !== "string" || method === "then") return undefined;
    return (...args: unknown[]) => {
      clientStore ??= createLocalStore();
      const fn = clientStore[method as keyof LibraryStore] as (...a: unknown[]) => unknown;
      return fn(...args);
    };
  },
});

const StoreContext = createContext<LibraryStore>(lazyStore);

export function StoreProvider({ children }: { children: ReactNode }) {
  return <StoreContext.Provider value={lazyStore}>{children}</StoreContext.Provider>;
}

export function useLibraryStore(): LibraryStore {
  return useContext(StoreContext);
}
