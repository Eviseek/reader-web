/** The bars hide this long after the last activity in their areas (global constraints). */
export const AUTO_HIDE_DELAY_MS = 3000;

/**
 * Whether the reader's chrome (top and bottom bars, overlay sidebar) is shown. It is visible
 * while disabled, while any hold is on (pointer or keyboard focus in a bar, an open menu), or
 * within `delayMs` of the last `poke()` or released hold. `onChange` fires only on a change.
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
    if (this.disposed || !this.enabled) return;
    this.show();
    this.restart();
  }

  /** Keeps the chrome shown while `on`; `reason` names the holder (holds are independent). */
  hold(reason: string, on: boolean): void {
    if (this.disposed) return;
    if (on) this.holds.add(reason);
    else if (!this.holds.delete(reason)) return;
    if (!this.enabled) return;
    if (this.holds.size > 0) {
      clearTimeout(this.timer);
      this.show();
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
      this.show();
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

  private show(): void {
    this.set(true);
  }

  private set(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.onChange(visible);
  }
}
