import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IdleChrome } from "./idle-chrome";

describe("IdleChrome", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function make() {
    const onChange = vi.fn<(visible: boolean) => void>();
    const chrome = new IdleChrome(3000, onChange);
    return { chrome, onChange };
  }

  it("is visible once enabled, then hides after the delay", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    vi.advanceTimersByTime(2999);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("restarts the delay on poke()", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    vi.advanceTimersByTime(2000);
    chrome.poke();
    vi.advanceTimersByTime(2000); // 4000 ms
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000); // 5000 ms
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("poke() shows hidden chrome again", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    vi.advanceTimersByTime(3000);
    chrome.poke();
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("never hides while a hold is on, and hides the delay after it is released", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    chrome.hold("zone-top", true);
    vi.advanceTimersByTime(60_000);
    expect(onChange).not.toHaveBeenCalled();
    chrome.hold("zone-top", false);
    vi.advanceTimersByTime(2999);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("keeps showing while any one of several holds is on", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    chrome.hold("menu:a", true);
    chrome.hold("menu:b", true);
    chrome.hold("menu:a", false);
    vi.advanceTimersByTime(10_000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("a hold shows hidden chrome at once", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    vi.advanceTimersByTime(3000);
    chrome.hold("zone-bottom", true);
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it("setEnabled(false) while hidden shows at once and never hides", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    vi.advanceTimersByTime(3000);
    expect(onChange).toHaveBeenLastCalledWith(false);
    chrome.setEnabled(false);
    expect(onChange).toHaveBeenLastCalledWith(true);
    chrome.poke();
    chrome.hold("zone-top", true);
    chrome.hold("zone-top", false);
    vi.advanceTimersByTime(60_000);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("hideNow hides at once and a poke shows again", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    vi.advanceTimersByTime(1000);
    chrome.hideNow();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
    // The pending timer is cleared: nothing more happens by itself.
    vi.advanceTimersByTime(60_000);
    expect(onChange).toHaveBeenCalledOnce();
    chrome.poke();
    expect(onChange).toHaveBeenLastCalledWith(true);
    // Shown again by a poke, it hides after the delay as usual.
    vi.advanceTimersByTime(3000);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("hideNow hides even while a hold is on; releasing the hold doesn't show again", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    chrome.hold("zone-top", true); // the pointer is still over the bar that held the ✕
    chrome.hideNow();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
    chrome.hold("zone-top", false);
    vi.advanceTimersByTime(60_000);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("hideNow works while disabled (sidebar pinned), and a poke or a new hold shows again", () => {
    const { chrome, onChange } = make();
    chrome.hideNow();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
    chrome.poke();
    expect(onChange).toHaveBeenLastCalledWith(true);
    // Disabled: no timer, so it stays shown.
    vi.advanceTimersByTime(60_000);
    expect(onChange).toHaveBeenCalledTimes(2);
    chrome.hideNow();
    chrome.hold("zone-top", true); // keyboard focus moving into the bar
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it("toggle() hides shown chrome and shows hidden chrome (a middle tap on a phone, #22)", () => {
    const { chrome, onChange } = make(); // disabled, as on a phone
    chrome.toggle();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
    chrome.toggle();
    expect(onChange).toHaveBeenLastCalledWith(true);
    // Disabled: no timer, so it stays shown.
    vi.advanceTimersByTime(60_000);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("toggle() hides even while a hold is on (a middle tap with a panel open)", () => {
    const { chrome, onChange } = make();
    chrome.hold("panel:progress", true);
    chrome.toggle();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("show() shows at once, and while enabled the delay hides it again", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    chrome.hideNow();
    chrome.show();
    expect(onChange).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(3000);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("dispose() clears the timer: no calls after it", () => {
    const { chrome, onChange } = make();
    chrome.setEnabled(true);
    vi.advanceTimersByTime(1000);
    chrome.dispose();
    vi.advanceTimersByTime(60_000);
    chrome.poke();
    vi.advanceTimersByTime(60_000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
