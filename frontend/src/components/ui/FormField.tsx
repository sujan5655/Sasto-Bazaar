import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-ink-300 focus:border-ink focus:ring-2 focus:ring-marigold/60 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-500";

export const inputErrorClass = "!border-rhodo focus:!border-rhodo focus:!ring-rhodo/20";

export const primaryButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-white transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-60";
export const accentButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-marigold px-7 text-sm font-semibold text-ink transition hover:bg-marigold-600 disabled:cursor-not-allowed disabled:opacity-60";
export const outlineButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-ink-200 bg-white px-6 text-sm font-semibold transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-60";

interface FormFieldProps {
  id: string;
  label: string;
  error?: string | null;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

/** Label + control + inline error. Give the control `id` and `aria-describedby={id + "-error"}`. */
export default function FormField({ id, label, error, hint, required, className = "", children }: FormFieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
        {required && <span className="text-rhodo" aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-medium text-rhodo">
          {error}
        </p>
      )}
    </div>
  );
}
