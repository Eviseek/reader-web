// Generates drm.epub: a minimal EPUB whose chapter is listed as AES-encrypted in
// META-INF/encryption.xml (as with Adobe ADEPT / other DRM), with unreadable chapter bytes.
// Run from apps/web: node --experimental-strip-types e2e/fixtures/make-drm.ts
import { writeFileSync } from "node:fs";
import { buildEpub } from "./epub-builder.ts";

const encryption = `<?xml version="1.0" encoding="utf-8"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"
    xmlns:enc="http://www.w3.org/2001/04/xmlenc#" xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
  <enc:EncryptedData>
    <enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/>
    <ds:KeyInfo><ds:KeyName>fixture-key</ds:KeyName></ds:KeyInfo>
    <enc:CipherData><enc:CipherReference URI="OEBPS/ch1.xhtml"/></enc:CipherData>
  </enc:EncryptedData>
</encryption>
`;

// Deterministic pseudo-random bytes stand in for ciphertext.
const garbage = Uint8Array.from({ length: 512 }, (_, i) => (i * 73 + 41) & 0xff);

const bytes = await buildEpub({
  metadata: `    <dc:title>Locked Book</dc:title>\n    <dc:creator>Fixture Author</dc:creator>`,
  navItems: `<li><a href="ch1.xhtml">Chapter 1</a></li>`,
  chapters: [{ id: "ch1", body: "" }],
  rawChapters: { ch1: garbage },
  extra: { "META-INF/encryption.xml": encryption },
});
writeFileSync(new URL("./drm.epub", import.meta.url), bytes);
console.log(`drm.epub: ${bytes.length} bytes`);
