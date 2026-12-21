import { Suspense } from "react";
import { ReaderView } from "@/components/reader/ReaderView";

async function BookRoute({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  return <ReaderView bookId={bookId} />;
}

// Suspense is required because reading `params` is dynamic under cacheComponents.
export default function ReadPage({ params }: PageProps<"/read/[bookId]">) {
  return (
    <Suspense fallback={<p className="p-10 text-muted-foreground">Loading…</p>}>
      <BookRoute params={params} />
    </Suspense>
  );
}
