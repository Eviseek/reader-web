"use client";

import { useState, type ComponentType } from "react";
import { Copy, Highlighter } from "lucide-react";
import type { ReaderSettings } from "@reader/shared";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useReaderSettings } from "@/lib/settings";
import { useChromeHold } from "./use-auto-hide";

/**
 * Outline icon button in the top bar's icon group: plain icon, subtle rounded background on
 * hover or while its menu is open / it is pressed. Task 11's bookmark button reuses it.
 */
export const TOOLBAR_ICON_BUTTON =
  "text-muted-foreground hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground dark:aria-expanded:bg-white/10 dark:aria-pressed:bg-white/10 [&_svg]:size-4.5";
export const TOOLBAR_ICON_STROKE = 1.75;

type Mode = ReaderSettings["selectMode"];
const MODES: { id: Mode; label: string; Icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: "copy", label: "Instant Copy", Icon: Copy },
  { id: "highlight", label: "Instant Highlight", Icon: Highlighter },
];

/** What releasing a text selection does. The button shows the current mode's icon. */
export function SelectModeMenu() {
  const { selectMode, set } = useReaderSettings();
  const current = MODES.find((m) => m.id === selectMode) ?? MODES[1];

  // Keep the bars up while the menu is open (#8).
  const [open, setOpen] = useState(false);
  useChromeHold("menu:select-mode", open);

  return (
    <DropdownMenu onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Select mode"
            title={`Select mode: ${current.label}`}
            data-mode={current.id}
            className={TOOLBAR_ICON_BUTTON}
          />
        }
      >
        <current.Icon strokeWidth={TOOLBAR_ICON_STROKE} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
        {MODES.map(({ id, label, Icon }) => {
          const active = id === selectMode;
          return (
            <DropdownMenuItem
              key={id}
              data-active={active}
              aria-current={active ? "true" : undefined}
              onClick={() => set({ selectMode: id })}
              className="gap-2.5 rounded-lg px-2.5 py-2 data-[active=true]:bg-muted data-[active=true]:font-medium dark:data-[active=true]:bg-white/10"
            >
              <Icon strokeWidth={TOOLBAR_ICON_STROKE} className="size-4.5 text-muted-foreground" />
              {label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
