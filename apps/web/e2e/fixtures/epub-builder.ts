// Shared helper for the fixture scripts (make-no-meta.ts, make-drm.ts).
// Builds a minimal EPUB 3 zip with jszip. `mimetype` must be the first entry, stored uncompressed.
import JSZip from "jszip";

export type Chapter = { id: string; body: string };

export type EpubSpec = {
  /** Extra <metadata> children (e.g. dc:title). Omit for a book with no metadata. */
  metadata?: string;
  chapters: Chapter[];
  /** <li> entries for the nav document's TOC; empty string = empty nav. */
  navItems: string;
  /** Extra files, path → content. */
  extra?: Record<string, string | Uint8Array>;
  /** Replace a chapter's bytes (e.g. with "encrypted" garbage). */
  rawChapters?: Record<string, Uint8Array>;
};

const xhtml = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>${title}</title></head>
<body>
${body}
</body>
</html>
`;

export async function buildEpub(spec: EpubSpec): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`,
  );
  const manifest = spec.chapters
    .map((c) => `    <item id="${c.id}" href="${c.id}.xhtml" media-type="application/xhtml+xml"/>`)
    .join("\n");
  const spine = spec.chapters.map((c) => `    <itemref idref="${c.id}"/>`).join("\n");
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:00000000-0000-4000-8000-000000000000</dc:identifier>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
${spec.metadata ?? ""}
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${manifest}
  </manifest>
  <spine>
${spine}
  </spine>
</package>
`,
  );
  zip.file(
    "OEBPS/nav.xhtml",
    xhtml("Contents", `<nav epub:type="toc" id="toc"><ol>${spec.navItems}</ol></nav>`),
  );
  for (const c of spec.chapters) {
    zip.file(`OEBPS/${c.id}.xhtml`, spec.rawChapters?.[c.id] ?? xhtml(c.id, c.body));
  }
  for (const [path, content] of Object.entries(spec.extra ?? {})) zip.file(path, content);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", mimeType: "application/epub+zip" });
}
