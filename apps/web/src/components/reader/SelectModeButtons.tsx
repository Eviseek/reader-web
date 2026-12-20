"use client";

import type { ComponentType } from "react";
import { Copy, Highlighter } from "lucide-react";
import type { ReaderSettings } from "@reader/shared";
import { Button } from "@/components/ui/button";
import { useReaderSettings } from "@/lib/settings";
import { TOOLBAR_ICON_BUTTON, TOOLBAR_ICON_STROKE } from "./chrome-styles";

type Mode = ReaderSettings["selectMode"];
const MODES: { id: Mode; label: string; Icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: "copy", label: "Instant Copy", Icon: Copy },
  { id: "highlight", label: "Instant Highlight", Icon: Highlighter },
];

/**
 * What releasing a text selection does: two radio-like toggle buttons, exactly one pressed.
 * Pressing the pressed one changes nothing (there is no "neither" mode).
 */
export function SelectModeButtons() {
  const { selectMode, set } = useReaderSettings();
  return (
    <div role="group" aria-label="Select mode" className="flex items-center gap-0.5">
      {MODES.map(({ id, label, Icon }) => (
        <Button
          key={id}
          variant="ghost"
          size="icon"
          aria-label={label}
          aria-pressed={selectMode === id}
          title={label}
          className={TOOLBAR_ICON_BUTTON}
          onClick={() => set({ selectMode: id })}
        >
          <Icon strokeWidth={TOOLBAR_ICON_STROKE} />
        </Button>
      ))}
    </div>
  );
}
