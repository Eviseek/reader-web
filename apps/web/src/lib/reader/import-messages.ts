import { DuplicateBookError, StorageQuotaError, StorageUnavailableError } from "../store/library-store";
import { ImportError, type ImportFailure } from "./import-book";

export const DUPLICATE_MESSAGE = "Already in your library";
export const GENERIC_IMPORT_MESSAGE = "Couldn't add this book.";

const IMPORT_MESSAGES: Record<ImportFailure, string> = {
  "not-epub": "That file isn't an EPUB.",
  corrupt: "This EPUB seems to be damaged.",
  "too-large": "Books up to 100 MB are supported.",
  drm: "This book is DRM-protected and can't be opened.",
};

/** Maps anything thrown while adding a book to the toast text the user sees. */
export function importErrorMessage(e: unknown): string {
  if (e instanceof ImportError) return IMPORT_MESSAGES[e.reason];
  if (e instanceof DuplicateBookError) return DUPLICATE_MESSAGE;
  if (e instanceof StorageUnavailableError) {
    return "Your browser is blocking storage, so books can't be saved (private mode?).";
  }
  if (e instanceof StorageQuotaError) return "Not enough browser storage to add this book.";
  return GENERIC_IMPORT_MESSAGE;
}
