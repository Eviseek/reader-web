"use client";

import type { ComponentType } from "react";
import { Copy, Highlighter } from "lucide-react";
import type { ReaderSettings } from "@reader/shared";
import { Button } from "@/components/ui/button";
import { useReaderSettings } from "@/lib/settings";
import { TOOLBAR_ICON_BUTTON, TOOLBAR_ICON_STROKE } from "./chrome-styles";

type Mode = ReaderSettings["selectMode"];
const MODES: Record<Mode, { label: string; Icon: ComponentType<{ className?: string; strokeWidth?: number }> }> = {
  copy: { label: "Instant Copy", Icon: Copy },
  highlight: { label: "Instant Highlight", Icon: Highlighter },
};
/** The desktop top bar's order. The mobile top bar lists Highlight first, as the owner did (#19). */
const DESKTOP_ORDER: readonly Mode[] = ["copy", "highlight"];

/**
 * What releasing a text selection does: two radio-like toggle buttons, exactly one pressed.
 * Pressing the pressed one changes nothing (there is no "neither" mode). `buttonClassName` adds
 * to each button's classes (the mobile bar makes them 44 px touch targets).
 */
export function SelectModeButtons({
  order = DESKTOP_ORDER,
  buttonClassName = "",
}: {
  order?: readonly Mode[];
  buttonClassName?: string;
}) {
  const { selectMode, set } = useReaderSettings();
  return (
    <div role="group" aria-label="Select mode" className="flex items-center gap-0.5">
      {order.map((id) => {
        const { label, Icon } = MODES[id];
        return (
          <Button
            key={id}
            variant="ghost"
            size="icon"
            aria-label={label}
            aria-pressed={selectMode === id}
            title={label}
            className={`${TOOLBAR_ICON_BUTTON} ${buttonClassName}`}
            onClick={() => set({ selectMode: id })}
          >
            <Icon strokeWidth={TOOLBAR_ICON_STROKE} />
          </Button>
        );
      })}
    </div>
  );
}
