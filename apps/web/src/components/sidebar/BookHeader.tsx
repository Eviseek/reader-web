"use client";

import { useEffect, useState } from "react";
import { BookOpen, Info } from "lucide-react";
import type { Book } from "@reader/shared";
import { useLibraryStore } from "@/lib/store/store-context";
import { BookInfoDialog } from "./BookInfoDialog";

/** Object URL of the book's cover, or undefined when it has none. Revoked on change/unmount. */
export function useCoverUrl(bookId: string): string | undefined {
  const store = useLibraryStore();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let cancelled = false;
    let made: string | undefined;
    store
      .getCover(bookId)
      .then((blob) => {
        if (cancelled || !blob) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch((e: unknown) => console.error("Failed to load cover", e));
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [store, bookId]);
  return url;
}

/** A cover image, or a quiet placeholder when the book has none. */
export function Cover({ url, className }: { url?: string; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- blob: URL, next/image can't optimise it
    <img src={url} alt="" className={`${className} rounded-sm object-cover shadow-sm ring-1 ring-border`} />
  ) : (
    <div
      data-testid="cover-placeholder"
      className={`${className} flex items-center justify-center rounded-sm bg-muted text-muted-foreground ring-1 ring-border`}
    >
      <BookOpen className="size-1/2" />
    </div>
  );
}

/** Cover thumbnail (38×54), bold title, muted author and the ⓘ button. */
export function BookHeader({ book }: { book: Book }) {
  const coverUrl = useCoverUrl(book.id);
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <Cover url={coverUrl} className="h-[54px] w-[38px] shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-2 text-sm leading-snug font-bold">{book.title}</h2>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{book.author}</p>
      </div>
      <button
        type="button"
        aria-label="Book info"
        onClick={() => setInfoOpen(true)}
        className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Info className="size-4" />
      </button>
      <BookInfoDialog book={book} coverUrl={coverUrl} open={infoOpen} onOpenChange={setInfoOpen} />
    </div>
  );
}
