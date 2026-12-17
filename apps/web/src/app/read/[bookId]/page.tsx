import { Suspense } from "react";
import { ReadPlaceholder } from "./ReadPlaceholder";

async function BookRoute({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  return <ReadPlaceholder bookId={bookId} />;
}

// Placeholder until the reader screen (Task 7). Suspense is required because
// reading `params` is dynamic under cacheComponents.
export default function ReadPage({ params }: { params: Promise<{ bookId: string }> }) {
  return (
    <Suspense fallback={<p className="p-10">Loading…</p>}>
      <BookRoute params={params} />
    </Suspense>
  );
}
