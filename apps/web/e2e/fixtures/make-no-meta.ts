// Generates no-meta.epub: no title, no author, no cover, an empty nav, 2 spine items.
// Run from apps/web: node --experimental-strip-types e2e/fixtures/make-no-meta.ts
import { writeFileSync } from "node:fs";
import { buildEpub } from "./epub-builder.ts";

const bytes = await buildEpub({
  navItems: "",
  chapters: [
    {
      id: "ch1",
      body: "<h1>Opening</h1>\n<p>The first section has a heading and a little text.</p>\n<p>It is enough to make a page.</p>",
    },
    {
      id: "ch2",
      body: "<p>The second section has no heading at all.</p>\n<p>Its fallback label is Section 2.</p>",
    },
  ],
});
writeFileSync(new URL("./no-meta.epub", import.meta.url), bytes);
console.log(`no-meta.epub: ${bytes.length} bytes`);
