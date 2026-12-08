"use client";

import { useEffect } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { dismissToast, type Toast, type ToastType } from "../store/toastSlice";

const ICONS: Record<ToastType, typeof Info> = {
  success: CircleCheck,
  error: CircleAlert,
  info: Info,
};

const ICON_COLORS: Record<ToastType, string> = {
  success: "text-marigold",
  error: "text-rhodo",
  info: "text-ink-300",
};

function ToastItem({ toast }: { toast: Toast }) {
  const dispatch = useAppDispatch();
  const Icon = ICONS[toast.type];

  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), 3500);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id]);

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      className="pointer-events-auto flex animate-toast-in items-center gap-3 rounded-2xl bg-ink py-3 pl-4 pr-3 text-sm text-white shadow-xl shadow-ink/25"
    >
      <Icon size={20} className={`shrink-0 ${ICON_COLORS[toast.type]}`} />
      <p className="flex-1">{toast.message}</p>
      <button
        type="button"
        onClick={() => dispatch(dismissToast(toast.id))}
        aria-label="Dismiss notification"
        className="rounded-full p-1 text-white/60 transition hover:bg-white/10 hover:text-white"
      >
        <X size={16} />
      </button>
    </div>
  );
}

export default function Toaster() {
  const toasts = useAppSelector((state) => state.toast.items);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="w-full sm:w-auto sm:min-w-72 sm:max-w-sm">
          <ToastItem toast={toast} />
        </div>
      ))}
    </div>
  );
}
