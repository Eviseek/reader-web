import { describe, expect, it } from "vitest";
import { encryptionIsDrm } from "./load-book";

const enc = (algorithm: string) => `<?xml version="1.0"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
  <enc:EncryptedData>
    <enc:EncryptionMethod Algorithm="${algorithm}"/>
    <enc:CipherData><enc:CipherReference URI="OEBPS/fonts/a.otf"/></enc:CipherData>
  </enc:EncryptedData>
</encryption>`;

describe("encryptionIsDrm", () => {
  it("allows IDPF and Adobe font obfuscation", () => {
    expect(encryptionIsDrm(enc("http://www.idpf.org/2008/embedding"))).toBe(false);
    expect(encryptionIsDrm(enc("http://ns.adobe.com/pdf/enc#RC"))).toBe(false);
  });

  it("flags real encryption", () => {
    expect(encryptionIsDrm(enc("http://www.w3.org/2001/04/xmlenc#aes128-cbc"))).toBe(true);
  });

  it("flags unparseable or unrecognized encryption.xml", () => {
    expect(encryptionIsDrm("<not xml")).toBe(true);
    expect(encryptionIsDrm("<encryption/>")).toBe(true);
  });
});
