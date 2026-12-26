"use client";

import { useTheme } from "next-themes";
import type { ReaderSettings } from "@reader/shared";
import { useReaderSettings } from "@/lib/settings";
import { THEMES } from "./AppearanceMenu";
import { PillRadioGroup } from "./PillRadioGroup";

/** For now only Light and Dark on the phone (#20); "System" stays a desktop choice. */
const OPTIONS = THEMES.filter((t) => t.id !== "system");

/**
 * The phone's theme panel (#20): a "Color" title and the Light and Dark pills. Picking one sets
 * the saved setting and next-themes together, as the desktop Aa menu does. One pill is always
 * checked (owner decision 3): a saved "system" checks the theme it resolves to right now.
 */
export function ThemePanel() {
  const { theme, set } = useReaderSettings();
  const { resolvedTheme, setTheme } = useTheme();
  // resolvedTheme is undefined until next-themes has read the page; then no pill is checked yet.
  const value = theme === "system" ? (resolvedTheme ?? null) : theme;

  return (
    <PillRadioGroup
      label="Color"
      options={OPTIONS}
      value={value}
      onChange={(id) => {
        const next = id as ReaderSettings["theme"];
        set({ theme: next });
        setTheme(next);
      }}
    />
  );
}
