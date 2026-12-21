"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import type { Book } from "@reader/shared";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function BookCard({
  book,
  cover,
  percent,
  onDelete,
}: {
  book: Book;
  cover?: Blob;
  percent: number;
  onDelete: (id: string) => void;
}) {
  const [coverUrl, setCoverUrl] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!cover) return;
    const url = URL.createObjectURL(cover);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URLs must be created and revoked with the effect lifecycle
    setCoverUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  return (
    <li data-testid="book-card" className="group relative flex flex-col gap-3">
      <Link href={`/read/${book.id}`} className="flex flex-col gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <div className="aspect-[2/3] overflow-hidden rounded-md bg-muted shadow-sm ring-1 ring-border transition-shadow group-hover:shadow-md">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob: URL, next/image can't optimise it
            <img data-testid="cover-image" src={coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <div
              data-testid="cover-placeholder"
              className="flex size-full items-center justify-center p-4 text-center"
            >
              <span className="line-clamp-5 font-serif text-lg leading-snug text-muted-foreground">
                {book.title}
              </span>
            </div>
          )}
        </div>
        <div className="space-y-0.5">
          <h2 className="line-clamp-2 font-serif text-base leading-snug">{book.title}</h2>
          <p className="line-clamp-1 text-sm text-muted-foreground">{book.author}</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div
            className="h-1 flex-1 overflow-hidden rounded-full bg-border"
            role="progressbar"
            aria-label="Reading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div className="h-full rounded-full bg-primary/70" style={{ width: `${percent}%` }} />
          </div>
          <span className="tabular-nums">{percent}%</span>
        </div>
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label="Book actions" />}
          className="absolute top-2 right-2 bg-card/85 shadow-sm backdrop-blur-sm"
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this book?</AlertDialogTitle>
            <AlertDialogDescription>
              “{book.title}” and its bookmarks and highlights will be removed from this browser.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => onDelete(book.id)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
