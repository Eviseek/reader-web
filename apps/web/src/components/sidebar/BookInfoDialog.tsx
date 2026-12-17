"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { Book } from "@reader/shared";
import { Cover } from "./BookHeader";

/** 740 * 1024 → "740 KB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** "en" → "English"; unknown codes are shown as they are. */
function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Full ISO dates are formatted; a bare year or odd text is shown as the book gave it. */
function formatPublished(value: string): string {
  const d = /^\d{4}-\d{2}-\d{2}/.test(value) ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" })
    : value;
}

/** Descriptions are sometimes HTML; show them as text. */
function plainText(html: string): string {
  return new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() ?? "";
}

export function BookInfoDialog({
  book,
  coverUrl,
  open,
  onOpenChange,
}: {
  book: Book;
  coverUrl?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { meta } = book;
  const description = meta.description ? plainText(meta.description) : "";
  const rows: [string, string | undefined][] = [
    ["Publisher", meta.publisher],
    ["Language", meta.language ? languageName(meta.language) : undefined],
    ["Published", meta.published ? formatPublished(meta.published) : undefined],
    ["Added", new Date(book.createdAt).toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" })],
    ["File size", formatFileSize(book.fileSize)],
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 isolate z-50 bg-black/30 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl bg-popover p-5 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
          <Dialog.Close
            aria-label="Close"
            className="absolute top-3 right-3 flex size-7 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X className="size-4" />
          </Dialog.Close>
          <div className="flex items-start gap-4 pr-8">
            <Cover url={coverUrl} className="h-[108px] w-[76px] shrink-0" />
            <div className="min-w-0">
              <Dialog.Title className="font-serif text-lg leading-snug font-semibold">{book.title}</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">{book.author}</Dialog.Description>
            </div>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {rows.map(([label, value]) =>
              value ? (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 break-words">{value}</dd>
                </div>
              ) : null,
            )}
          </dl>
          {description && <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{description}</p>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
