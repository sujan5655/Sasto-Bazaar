"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { LoaderCircle, TriangleAlert } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for destructive actions (delete, cancel order). */
  tone?: "danger" | "default";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Modal confirmation for destructive or irreversible actions. */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Keep it",
  tone = "default",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus(); // safest default focus for a destructive prompt
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, loading, onCancel]);

  if (!open) return null;

  const danger = tone === "danger";
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center">
      <div
        className="absolute inset-0 animate-fade-in bg-ink/50 backdrop-blur-[2px]"
        onClick={() => !loading && onCancel()}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={description ? "confirm-desc" : undefined}
        className="relative w-full max-w-md animate-dialog-in rounded-3xl bg-white p-6 shadow-2xl shadow-ink/30 sm:p-7"
      >
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
            danger ? "bg-rhodo-100 text-rhodo" : "bg-marigold-100 text-ink"
          }`}
        >
          <TriangleAlert size={22} />
        </span>
        <h2 id="confirm-title" className="mt-4 text-xl font-bold">
          {title}
        </h2>
        {description && (
          <div id="confirm-desc" className="mt-2 text-sm leading-relaxed text-ink-500">
            {description}
          </div>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="h-11 rounded-full border border-ink-200 px-6 text-sm font-semibold transition hover:border-ink disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white transition disabled:opacity-70 ${
              danger ? "bg-rhodo hover:bg-rhodo/90" : "bg-ink hover:bg-ink-700"
            }`}
          >
            {loading && <LoaderCircle size={16} className="animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
