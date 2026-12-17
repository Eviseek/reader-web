"use client";

import { useEffect, useState } from "react";
import { useLibraryStore } from "@/lib/store/store-context";

export function ReadPlaceholder({ bookId }: { bookId: string }) {
  const store = useLibraryStore();
  const [title, setTitle] = useState<string>();

  useEffect(() => {
    void store.getBook(bookId).then((b) => setTitle(b?.title ?? "Book not found"));
  }, [store, bookId]);

  return <h1 className="p-10 font-serif text-2xl">{title ?? "Loading…"}</h1>;
}
