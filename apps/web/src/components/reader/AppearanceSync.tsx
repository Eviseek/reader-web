"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { useReaderSettings, useSettingsHydrated } from "@/lib/settings";

/**
 * next-themes keeps its own copy of the choice (its localStorage key `theme`), which is what
 * lets it set the `dark` class before first paint, with no flash. Our saved reader settings
 * are the source of truth, so once they're loaded this makes next-themes agree with them
 * (e.g. if one of the two storage keys was cleared).
 */
export function AppearanceSync() {
  const hydrated = useSettingsHydrated();
  const { theme } = useReaderSettings();
  const { theme: applied, setTheme } = useTheme();
  useEffect(() => {
    if (hydrated && applied !== undefined && applied !== theme) setTheme(theme);
    // Only react to the saved setting; `applied` changes are our own doing (the menu sets both).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, theme]);
  return null;
}
