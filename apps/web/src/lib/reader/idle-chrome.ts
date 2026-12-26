/** The bars hide this long after the last activity in their areas (global constraints). */
export const AUTO_HIDE_DELAY_MS = 3000;

/**
 * Whether the reader's chrome (top and bottom bars, overlay sidebar) is shown. It is visible
 * while disabled, while any hold is on (pointer or keyboard focus in a bar, an open menu), or
 * within `delayMs` of the last `poke()` or released hold. `onChange` fires only on a change.
 * `hideNow()` (the mobile ✕) hides at once, in any state; the next `poke()`, `show()` or new hold
 * shows the chrome again, also while disabled. `toggle()` (a middle tap on a phone, #22) is
 * `hideNow()` when shown and `show()` when hidden.
 *
 * A plain class rather than a hook, so its timing can be tested with fake timers and no React.
 */
export class IdleChrome {
  private enabled = false;
  private visible = true;
  private disposed = false;
  private readonly holds = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly delayMs: number,
    private readonly onChange: (visible: boolean) => void,
  ) {}

  /** Activity: show now, and hide `delayMs` later unless something else happens. */
  poke(): void {
    if (this.disposed) return;
    this.set(true); // a no-op unless hidden; while disabled, only `hideNow` can have hidden it
    if (this.enabled) this.restart();
  }

  /** Shows at once (a tap asking for the bars); while enabled, the delay then hides it again. */
  show(): void {
    this.poke();
  }

  /** Hides when shown, shows when hidden (a middle tap on a phone, #22). */
  toggle(): void {
    if (this.visible) this.hideNow();
    else this.show();
  }

  /**
   * Hides at once, as the delay would (the mobile ✕). It hides even while a hold is on or while
   * disabled, because the user asked for it; releasing that hold later doesn't show it again.
   */
  hideNow(): void {
    if (this.disposed) return;
    clearTimeout(this.timer);
    this.set(false);
  }

  /** Keeps the chrome shown while `on`; `reason` names the holder (holds are independent). */
  hold(reason: string, on: boolean): void {
    if (this.disposed) return;
    if (on) this.holds.add(reason);
    else if (!this.holds.delete(reason)) return;
    if (!this.enabled) {
      if (on) this.set(true); // undoes a `hideNow` (e.g. keyboard focus moving into a bar)
      return;
    }
    if (this.holds.size > 0) {
      clearTimeout(this.timer);
      this.set(true);
    } else {
      // The delay runs from when the last holder let go (e.g. the pointer left the bar).
      this.restart();
    }
  }

  /** Disabled (sidebar pinned): always visible. Enabling starts the delay. */
  setEnabled(on: boolean): void {
    if (this.disposed || on === this.enabled) return;
    this.enabled = on;
    if (on) {
      this.restart();
    } else {
      clearTimeout(this.timer);
      this.set(true);
    }
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
  }

  private restart(): void {
    clearTimeout(this.timer);
    if (this.holds.size > 0) return;
    this.timer = setTimeout(() => this.set(false), this.delayMs);
  }

  private set(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.onChange(visible);
  }
}
