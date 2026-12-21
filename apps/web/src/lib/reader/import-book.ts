import type { Book } from "@reader/shared";

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export type ImportFailure = "not-epub" | "corrupt" | "too-large" | "drm";

export class ImportError extends Error {
  constructor(
    public reason: ImportFailure,
    msg: string,
  ) {
    super(msg);
    this.name = "ImportError";
  }
}

async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Parses an EPUB File into a new `Book` record (not yet stored) plus its cover.
 * Throws `ImportError` with a reason the UI maps to a toast:
 * - too-large: over MAX_UPLOAD_BYTES (checked before reading anything)
 * - not-epub: not a zip, or a zip without META-INF/container.xml
 * - drm: META-INF/encryption.xml encrypts content (font obfuscation alone is allowed)
 * - corrupt: a zip that can't be read or that foliate-js can't parse
 *
 * foliate-js is loaded lazily, so this module is safe to import from server code.
 */
export async function parseEpub(file: File): Promise<{ book: Book; cover?: Blob }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ImportError("too-large", `File is ${file.size} bytes; the limit is ${MAX_UPLOAD_BYTES}`);
  }
  const [{ openEpub, EpubOpenError }, { buildPageMap }, { bookMetadata }] = await Promise.all([
    import("./foliate/load-book"),
    import("./foliate/page-map"),
    import("./foliate/metadata"),
  ]);

  let foliateBook;
  try {
    foliateBook = await openEpub(file);
  } catch (e) {
    if (e instanceof EpubOpenError) throw new ImportError(e.reason, e.message);
    throw new ImportError("corrupt", String(e));
  }

  try {
    const [pageMap, fileHash, cover] = await Promise.all([
      buildPageMap(foliateBook),
      sha256Hex(file),
      foliateBook.getCover?.().catch(() => null) ?? Promise.resolve(null),
    ]);
    const { title, author, meta } = bookMetadata(foliateBook, file.name);
    const now = new Date().toISOString();
    const book: Book = {
      id: crypto.randomUUID(),
      title,
      author,
      format: "epub",
      fileHash,
      fileSize: file.size,
      meta,
      pageMap,
      createdAt: now,
      updatedAt: now,
    };
    return cover && cover.size > 0 ? { book, cover } : { book };
  } catch (e) {
    throw new ImportError("corrupt", `Could not read the book's contents: ${String(e)}`);
  } finally {
    foliateBook.destroy?.();
  }
}
