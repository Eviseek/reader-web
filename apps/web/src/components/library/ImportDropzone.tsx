"use client";

import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

/**
 * Makes its whole area a drop target and owns the hidden file input.
 * `children` receives `openPicker` so the header can render the "Add book" button.
 */
export function ImportDropzone({
  onFiles,
  children,
}: {
  onFiles: (files: File[]) => void;
  children: (openPicker: () => void) => ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  // dragenter/leave fire for every child element, so count them instead of toggling.
  const depth = useRef(0);
  const inputId = useId();
  const openPicker = () => document.getElementById(inputId)?.click();

  return (
    <div
      className="relative min-h-screen"
      onDragEnter={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth.current += 1;
        setDragging(true);
      }}
      onDragOver={(e) => {
        if (hasFiles(e)) e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!hasFiles(e)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setDragging(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth.current = 0;
        setDragging(false);
        onFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        id={inputId}
        data-testid="file-input"
        type="file"
        hidden
        multiple
        accept=".epub,application/epub+zip"
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = ""; // allow picking the same file again
        }}
      />
      {children(openPicker)}
      {dragging && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/85 backdrop-blur-sm"
          role="status"
        >
          <p className="rounded-2xl border-2 border-dashed border-ring px-10 py-8 font-serif text-2xl">
            Drop EPUB to add
          </p>
        </div>
      )}
    </div>
  );
}
