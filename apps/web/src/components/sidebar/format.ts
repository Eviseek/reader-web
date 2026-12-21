/** 740 * 1024 → "740 KB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/**
 * Full ISO dates are formatted; a bare year or odd text is shown as the book gave it.
 * "1998-06-01" parses as UTC midnight, so it is also formatted in UTC: in local time it
 * would show May 31 west of Greenwich.
 */
export function formatPublished(value: string): string {
  const d = /^\d{4}-\d{2}-\d{2}/.test(value) ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
    : value;
}
