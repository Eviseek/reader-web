import { describe, expect, it } from "vitest";
import { formatFileSize, formatPublished } from "./format";

describe("formatPublished", () => {
  it("shows the same calendar day in every timezone", () => {
    for (const tz of ["America/New_York", "Pacific/Auckland", "UTC"]) {
      const before = process.env.TZ;
      process.env.TZ = tz;
      try {
        expect(formatPublished("1998-06-01")).toBe("June 1, 1998");
        expect(formatPublished("1998-06-01T00:00:00Z")).toBe("June 1, 1998");
      } finally {
        if (before === undefined) delete process.env.TZ;
        else process.env.TZ = before;
      }
    }
  });
  it("leaves a bare year or odd text alone", () => {
    expect(formatPublished("1998")).toBe("1998");
    expect(formatPublished("circa 1900")).toBe("circa 1900");
  });
});

describe("formatFileSize", () => {
  it("is human readable", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(740 * 1024)).toBe("740 KB");
    expect(formatFileSize(5.5 * 1024 * 1024)).toBe("5.5 MB");
  });
});
