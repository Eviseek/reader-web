import { describe, expect, it } from "vitest";
import { pageTurnFor } from "./page-keys";

const ev = (key: string, target: EventTarget | null = document.body, extra: Partial<KeyboardEvent> = {}) => ({
  key,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  defaultPrevented: false,
  target,
  ...extra,
});
const el = (html: string) => {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  return host.firstElementChild as HTMLElement;
};

describe("pageTurnFor", () => {
  it("maps all defaults", () => {
    for (const key of ["ArrowRight", "ArrowDown", "PageDown", " "]) expect(pageTurnFor(ev(key))).toBe("next");
    for (const key of ["ArrowLeft", "ArrowUp", "PageUp"]) expect(pageTurnFor(ev(key))).toBe("prev");
  });

  it("ignores other keys", () => {
    for (const key of ["a", "Enter", "toString"]) expect(pageTurnFor(ev(key))).toBeNull();
  });

  it("ignores modifiers", () => {
    for (const m of ["shiftKey", "ctrlKey", "altKey", "metaKey"] as const)
      expect(pageTurnFor(ev("ArrowRight", document.body, { [m]: true }))).toBeNull();
  });

  it("ignores typing targets", () => {
    const editable = el("<div></div>");
    // jsdom doesn't compute isContentEditable from the attribute.
    Object.defineProperty(editable, "isContentEditable", { value: true });
    for (const t of [el("<input>"), el("<textarea></textarea>"), editable]) expect(pageTurnFor(ev("ArrowRight", t))).toBeNull();
  });

  it("leaves controls their arrows", () => {
    expect(pageTurnFor(ev("ArrowRight", el('<div role="slider"></div>')))).toBeNull();
    // The phone panels' pill rows (#20): arrows move between the pills.
    expect(pageTurnFor(ev("ArrowLeft", el('<button role="radio">Dark</button>')))).toBeNull();
    const menu = el('<div role="menu"><span>x</span></div>');
    expect(pageTurnFor(ev("ArrowRight", menu.firstElementChild))).toBeNull();
  });

  it("space presses a focused button", () => {
    const button = el("<button>b</button>");
    expect(pageTurnFor(ev(" ", button))).toBeNull();
    expect(pageTurnFor(ev("ArrowRight", button))).toBe("next");
  });

  it("defaultPrevented wins", () => {
    expect(pageTurnFor(ev("ArrowRight", document.body, { defaultPrevented: true }))).toBeNull();
  });
});
