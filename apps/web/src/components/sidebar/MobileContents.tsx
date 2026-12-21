"use client";

import { useEffect, useRef, type RefObject } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useReaderContext } from "../reader/reader-context";
import { useChromeHold } from "../reader/use-auto-hide";
import { SidebarContent, sidebarIconButton, type JumpTarget } from "./SidebarContent";

/**
 * The phone's full-page contents view (#20 ☰): a modal layer over the reader with ✕ ("Close
 * contents") at the top right, and `SidebarContent` (book, search, lists, tabs at the bottom)
 * filling the rest. No Library link (owner decision 2).
 *
 * Base UI's Dialog traps focus, closes on Escape, and makes the rest of the page inert while open.
 * Closed by ✕ or Escape, focus goes back to ☰ (`returnFocus`). Closed by a jump, focus goes to
 * the book instead (`jump` does that), so Space turns the page at once.
 */
export function MobileContents({
  open,
  onClose,
  returnFocus,
}: {
  open: boolean;
  onClose(): void;
  returnFocus: RefObject<HTMLButtonElement | null>;
}) {
  const { jump } = useReaderContext();
  // Keep the bars up underneath, so closing it shows the reader as it was left.
  useChromeHold("contents", open);
  const closedByJump = useRef(false);
  useEffect(() => {
    if (open) closedByJump.current = false;
  }, [open]);

  const onJump = (target: JumpTarget): Promise<void> => {
    closedByJump.current = true;
    onClose();
    return jump(target);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Popup
          data-testid="mobile-contents"
          // Base UI's dialog is modal (focus trap, the page outside inert) but doesn't say so to
          // assistive tech; aria-modal does.
          aria-modal="true"
          finalFocus={() => (closedByJump.current ? false : (returnFocus.current ?? true))}
          className="fixed inset-0 z-50 flex flex-col bg-reading text-foreground outline-none"
        >
          <Dialog.Title className="sr-only">Contents</Dialog.Title>
          <SidebarContent
            touch
            onJump={onJump}
            end={
              <Dialog.Close aria-label="Close contents" title="Close contents" className={sidebarIconButton(true)}>
                <X className="size-5" />
              </Dialog.Close>
            }
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
