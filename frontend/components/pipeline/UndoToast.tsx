"use client";

import { STAGE_MAP } from "@/lib/pipeline-data";
import type { ErrorToastState, UndoState } from "@/hooks/usePipelineStore";

export function UndoToast({
  undoState,
  errorToast,
  onUndo,
  onDismissUndo,
  onDismissError,
}: {
  undoState: UndoState | null;
  errorToast: ErrorToastState | null;
  onUndo: () => void;
  onDismissUndo: () => void;
  onDismissError: () => void;
}) {
  if (!undoState && !errorToast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4">
      {errorToast && (
        <div
          role="alert"
          className="pointer-events-auto flex items-center gap-3 rounded-[12px] border border-[#FF8A8F]/50 bg-[#16202A] px-4 py-2.5 text-xs text-[#EAF0F6] shadow-xl"
        >
          <span className="text-[#FF8A8F]">{errorToast.message}</span>
          {errorToast.retry && (
            <button
              type="button"
              onClick={errorToast.retry}
              className="rounded-[8px] border border-[#FF8A8F]/50 bg-[#FF8A8F]/15 px-2.5 py-1 font-semibold text-[#FF8A8F] hover:bg-[#FF8A8F]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="text-[#93A1B0] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            Dismiss
          </button>
        </div>
      )}

      {undoState && (
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-3 rounded-[12px] border border-[#344453] bg-[#111820] px-4 py-2.5 text-xs text-[#EAF0F6] shadow-xl"
        >
          <span>
            <strong className="font-semibold">{undoState.leadTitle}</strong>{" "}
            moved to {STAGE_MAP[undoState.toStage].name}
          </span>
          <button
            type="button"
            onClick={onUndo}
            className="rounded-[8px] bg-[#1FD19A] px-2.5 py-1 font-semibold text-[#04241A] hover:bg-[#19B987] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={onDismissUndo}
            aria-label="Close undo notification"
            className="text-[#93A1B0] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
