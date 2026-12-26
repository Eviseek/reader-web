"use client";

import { useEffect, useRef, useState, type ComponentType, type ReactNode, type Ref } from "react";
import { List, SlidersHorizontal, Sun, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AmbientPage } from "./Ambient";
import { BarZone } from "./BarZone";
import { CHROME_MOTION_MS, MOBILE_BAR_BUTTON, SLIDE } from "./chrome-styles";
import { useChromeHold } from "./use-auto-hide";
import { ProgressPanel } from "./ProgressPanel";
import { ReadingSettingsPanel } from "./ReadingSettingsPanel";
import { ThemePanel } from "./ThemePanel";
import { usePresence } from "./use-presence";
import { useReaderContext } from "./reader-context";
import { useSliderJump } from "./use-slider-jump";

/** The panels the bottom bar opens by expanding upward (#20). ☰ opens the full-page contents instead. */
export type MobilePanel = "theme" | "progress" | "settings";

type Icon = ComponentType<{ className?: string; strokeWidth?: number }>;

const PANELS: { id: MobilePanel; label: string; Icon: Icon }[] = [
  { id: "theme", label: "Theme", Icon: Sun },
  { id: "progress", label: "Progress", Icon: SlidersHorizontal },
  { id: "settings", label: "Reading settings", Icon: Type },
];

type Slider = ReturnType<typeof useSliderJump>;

/** Each panel's content, shown in the expanded bar above the icon row. */
const PANEL_BODY: Record<MobilePanel, (slider: Slider) => ReactNode> = {
  theme: () => <ThemePanel />,
  progress: (slider) => <ProgressPanel slider={slider} />,
  settings: () => <ReadingSettingsPanel />,
};

const panelId = (id: MobilePanel) => `mobile-panel-${id}`;

/**
 * The phone bottom bar (#20): ☰ Contents, ☀ Theme, Progress and "A" Reading settings, in four
 * equal columns. No page arrows and no count (owner decision 1); hidden, its zone shows the count
 * in the bottom-right corner (#23).
 *
 * A panel opens by expanding the bar upward: its content sits above the icon row on the bar's own
 * surface, with no seam. The zone itself keeps its 48 px place in the layout, so the book area
 * never resizes; the expanded part is absolutely positioned above it and overlays the page. It
 * slides up from behind the icon row with `SLIDE` (instant with reduced motion), and back down
 * when it closes or the bars hide. One panel at a time: `onPanel` replaces the open one.
 * Escape, or its button pressed again, closes it.
 */
export function MobileBottomBar({
  panel,
  onPanel,
  contentsOpen,
  onContents,
  contentsButtonRef,
}: {
  panel: MobilePanel | null;
  onPanel(p: MobilePanel | null): void;
  contentsOpen: boolean;
  onContents(): void;
  /** ☰, for the contents view to give focus back to when it closes. */
  contentsButtonRef: Ref<HTMLButtonElement>;
}) {
  const { relocate, chrome } = useReaderContext();
  // The progress panel's slider, held here so the hidden-bars corner count shows the same page
  // (a held slider target too), as on desktop.
  const slider = useSliderJump();
  // While a panel is open, the bars stay up.
  useChromeHold(`panel:${panel ?? ""}`, panel !== null);
  const buttons = useRef<Partial<Record<MobilePanel, HTMLButtonElement | null>>>({});
  const panelRef = useRef<HTMLDivElement>(null);
  // Escape closes the open panel. Focus inside it goes back to its button, not to the body as
  // the panel leaves. Like the overlay sidebar's Escape: not while a dialog handles it.
  useEffect(() => {
    if (panel === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[role=dialog]")) return;
      if (panelRef.current?.contains(document.activeElement)) buttons.current[panel]?.focus();
      onPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, onPanel]);
  const expanded = panel !== null && chrome.visible;
  const presence = usePresence(expanded, CHROME_MOTION_MS);
  // The panel to draw while the expansion slides away after closing (adjusted during render, as
  // in usePresence, so there is no frame with the wrong content).
  const [lastPanel, setLastPanel] = useState<MobilePanel>(panel ?? "theme");
  if (panel !== null && panel !== lastPanel) setLastPanel(panel);
  const shown = panel ?? lastPanel;
  const shownLabel = PANELS.find((p) => p.id === shown)!.label;

  return (
    <div className="relative z-35 shrink-0">
      {presence.mounted && (
        <div
          ref={panelRef}
          id={panelId(shown)}
          data-testid="mobile-panel"
          data-autohide=""
          role="region"
          aria-label={shownLabel}
          inert={presence.leaving}
          // No z-index: the zone below (z-35) paints over it, so it slides out from behind the icon row.
          className={`absolute inset-x-0 bottom-full bg-reading ${SLIDE} starting:translate-y-full starting:opacity-0 ${
            presence.leaving ? "pointer-events-none translate-y-full opacity-0" : ""
          }`}
        >
          <div data-testid={`mobile-panel-body-${shown}`} className="min-h-12 px-4 pt-4 pb-2">
            {PANEL_BODY[shown](slider)}
          </div>
        </div>
      )}
      <BarZone
        edge="bottom"
        visible={chrome.visible}
        dimmed={false}
        tintShown={false}
        onActivity={chrome.poke}
        onHold={(on) => chrome.hold("zone-bottom", on)}
        ambient={<AmbientPage count={relocate ? `${slider.shown}/${slider.total}` : null} variant="mobile" />}
        // #22: only a middle tap or the top zone brings the bars back on a phone, not the bottom.
        revealOnTap={false}
      >
        <footer data-testid="bottom-bar" className="grid h-12 grid-cols-4 items-center justify-items-center bg-reading px-1">
          <Button
            ref={contentsButtonRef}
            variant="ghost"
            size="icon"
            aria-label="Contents"
            title="Contents"
            aria-haspopup="dialog"
            aria-expanded={contentsOpen}
            onClick={onContents}
            className={MOBILE_BAR_BUTTON}
          >
            <List />
          </Button>
          {PANELS.map(({ id, label, Icon }) => (
            <Button
              key={id}
              ref={(el) => {
                buttons.current[id] = el;
              }}
              variant="ghost"
              size="icon"
              aria-label={label}
              title={label}
              aria-expanded={panel === id}
              aria-controls={panel === id ? panelId(id) : undefined}
              onClick={() => onPanel(panel === id ? null : id)}
              className={MOBILE_BAR_BUTTON}
            >
              <Icon />
            </Button>
          ))}
        </footer>
      </BarZone>
    </div>
  );
}
