"use client";

import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { useLibraryStore } from "@/lib/store/store-context";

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
