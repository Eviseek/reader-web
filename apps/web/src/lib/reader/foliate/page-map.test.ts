import { describe, expect, it } from "vitest";
import { buildEpub } from "../../../../e2e/fixtures/epub-builder.ts";
import { normalizedText } from "../text-offsets";
import { openEpub } from "./load-book";
import { buildPageMap } from "./page-map";

// Invalid XHTML: `&nbsp;` is not a predefined XML entity and there is no DTD declaring it.
const BROKEN = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>broken</title></head>
<body>
<h1>Broken&nbsp;Chapter</h1>
<p>First paragraph of a chapter that an XML parser rejects.</p>
<p>Second paragraph, still visible when parsed as HTML.</p>
</body>
</html>
`;

describe("buildPageMap", () => {
  it("counts an invalid-XHTML section the way foliate renders it (re-parsed as text/html)", async () => {
    const bytes = await buildEpub({
      metadata: "<dc:title>Broken</dc:title>",
      navItems: '<li><a href="ok.xhtml">OK</a></li><li><a href="bad.xhtml">Bad</a></li>',
      chapters: [
        { id: "ok", body: "<p>A valid chapter.</p>" },
        { id: "bad", body: "" },
      ],
      rawChapters: { bad: new TextEncoder().encode(BROKEN) },
    });
    const book = await openEpub(new File([bytes as BlobPart], "broken.epub"));

    // Precondition: the XHTML parse really fails, so the fallback is exercised.
    const xml = new DOMParser().parseFromString(BROKEN, "application/xhtml+xml");
    expect(xml.getElementsByTagName("parsererror").length).toBeGreaterThan(0);

    const expected = normalizedText(new DOMParser().parseFromString(BROKEN, "text/html"));
    expect(expected).toContain("Second paragraph, still visible when parsed as HTML.");

    const map = await buildPageMap(book);
    const bad = map.sections.find((s) => s.href.endsWith("bad.xhtml"))!;
    expect(bad.charCount).toBe(expected.length);
    expect(map.totalChars).toBe("A valid chapter.".length + expected.length);
  });
});
