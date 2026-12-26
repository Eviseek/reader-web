"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import type { FontId, ReaderSettings } from "@reader/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FONT_STACKS } from "@/lib/reader/foliate/styles";
import { useReaderSettings } from "@/lib/settings";
import { useChromeHold } from "./use-auto-hide";

export const FONTS: { id: FontId; label: string }[] = [
  { id: "publisher", label: "Publisher default" },
  { id: "literata", label: "Literata" },
  { id: "georgia", label: "Georgia" },
  { id: "inter", label: "Inter" },
  { id: "atkinson", label: "Atkinson Hyperlegible" },
];

export const THEMES: { id: ReaderSettings["theme"]; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

/** The Aa menu: the reading font (each entry in its own typeface) and the theme. */
export function AppearanceMenu() {
  const { font, theme, set } = useReaderSettings();
  const { setTheme } = useTheme();

  // Keep the bars up while the menu is open (#8).
  const [open, setOpen] = useState(false);
  useChromeHold("menu:appearance", open);

  return (
    <DropdownMenu onOpenChange={setOpen}>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Appearance" className="font-serif text-sm" />}>
        Aa
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Font</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={font} onValueChange={(v) => set({ font: v as FontId })}>
            {FONTS.map(({ id, label }) => (
              <DropdownMenuRadioItem
                key={id}
                value={id}
                style={id === "publisher" ? undefined : { fontFamily: FONT_STACKS[id] }}
              >
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(v) => {
              const next = v as ReaderSettings["theme"];
              set({ theme: next });
              setTheme(next);
            }}
          >
            {THEMES.map(({ id, label }) => (
              <DropdownMenuRadioItem key={id} value={id}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
