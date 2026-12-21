"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import type { Book } from "@reader/shared";
import { Cover, useCoverUrl } from "./Cover";
import { useChromeHold } from "../reader/use-auto-hide";
import { BookInfoDialog } from "./BookInfoDialog";

/** Cover thumbnail (38×54), bold title, muted author and the ⓘ button (44 px with `touch`). */
export function BookHeader({ book, touch = false }: { book: Book; touch?: boolean }) {
  const coverUrl = useCoverUrl(book.id);
  const [infoOpen, setInfoOpen] = useState(false);
  // Keep the bars and the overlay sidebar up while the dialog is open (#8).
  useChromeHold("menu:book-info", infoOpen);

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
        className={`flex ${touch ? "size-11" : "size-7"} shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50`}
      >
        <Info className="size-4" />
      </button>
      <BookInfoDialog book={book} coverUrl={coverUrl} open={infoOpen} onOpenChange={setInfoOpen} />
    </div>
  );
}
