import type { FoliateBook } from "./foliate-types";

/**
 * Opens an EPUB Blob into a foliate-js book object.
 *
 * We build the zip loader ourselves (instead of foliate's `makeBook`) so that we can
 * tell the failure modes apart: not a zip, a broken zip, a zip that is not an EPUB,
 * DRM, or an EPUB foliate can't parse. `makeBook` collapses these into one error.
 * The loader mirrors `makeZipLoader` in view.js at the pinned commit.
 */

export type OpenFailure = "not-epub" | "corrupt" | "drm";

export class EpubOpenError extends Error {
  constructor(
    public reason: OpenFailure,
    message: string,
  ) {
    super(message);
    this.name = "EpubOpenError";
  }
}

type ZipEntry = {
  filename: string;
  uncompressedSize: number;
  getData(writer: unknown): Promise<unknown>;
};
type ZipModule = {
  configure(o: { useWebWorkers: boolean }): void;
  ZipReader: new (reader: unknown) => { getEntries(): Promise<ZipEntry[]> };
  BlobReader: new (blob: Blob) => unknown;
  TextWriter: new () => unknown;
  BlobWriter: new (type?: string) => unknown;
};
type EpubModule = {
  EPUB: new (loader: {
    loadText(name: string): Promise<string | null> | null;
    loadBlob(name: string, type?: string): Promise<Blob | null> | null;
    getSize(name: string): number;
  }) => { init(): Promise<FoliateBook> };
};

/** Font obfuscation (IDPF and Adobe) also lives in encryption.xml, but it is not DRM. */
const OBFUSCATION = new Set(["http://www.idpf.org/2008/embedding", "http://ns.adobe.com/pdf/enc#RC"]);
const ENC_NS = "http://www.w3.org/2001/04/xmlenc#";

async function isZip(file: Blob): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
}

/** True when encryption.xml encrypts anything with a non-obfuscation algorithm. */
export function encryptionIsDrm(xml: string): boolean {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) return true;
  const data = Array.from(doc.getElementsByTagNameNS(ENC_NS, "EncryptedData"));
  // Unknown structure (e.g. no xmlenc elements at all): treat as protected.
  if (data.length === 0) return true;
  return data.some((el) => {
    const algorithm = el.getElementsByTagNameNS(ENC_NS, "EncryptionMethod")[0]?.getAttribute("Algorithm");
    return !algorithm || !OBFUSCATION.has(algorithm);
  });
}

export async function openEpub(file: Blob): Promise<FoliateBook> {
  if (!file.size || !(await isZip(file))) throw new EpubOpenError("not-epub", "Not a zip file");

  const zip = (await import("../../../../vendor/foliate-js/vendor/zip.js")) as unknown as ZipModule;
  zip.configure({ useWebWorkers: false });
  let entries: ZipEntry[];
  try {
    entries = await new zip.ZipReader(new zip.BlobReader(file)).getEntries();
  } catch (e) {
    throw new EpubOpenError("corrupt", `Unreadable zip: ${String(e)}`);
  }
  const map = new Map(entries.map((e) => [e.filename, e]));
  const loadText = (name: string) =>
    map.has(name) ? (map.get(name)!.getData(new zip.TextWriter()) as Promise<string>) : null;
  const loadBlob = (name: string, type?: string) =>
    map.has(name) ? (map.get(name)!.getData(new zip.BlobWriter(type)) as Promise<Blob>) : null;
  const getSize = (name: string) => map.get(name)?.uncompressedSize ?? 0;

  if (!map.has("META-INF/container.xml")) {
    throw new EpubOpenError("not-epub", "Zip has no META-INF/container.xml");
  }

  let encryption: string | null;
  try {
    encryption = await loadText("META-INF/encryption.xml");
  } catch (e) {
    throw new EpubOpenError("corrupt", `Unreadable encryption.xml: ${String(e)}`);
  }
  if (encryption !== null && encryptionIsDrm(encryption)) {
    throw new EpubOpenError("drm", "EPUB is encrypted (DRM)");
  }

  const { EPUB } = (await import("../../../../vendor/foliate-js/epub.js")) as unknown as EpubModule;
  try {
    const book = await new EPUB({ loadText, loadBlob, getSize }).init();
    if (!book.sections?.length) throw new Error("EPUB has no spine sections");
    return book;
  } catch (e) {
    throw new EpubOpenError("corrupt", `EPUB parse failed: ${String(e)}`);
  }
}
