import type { StatusMeta } from "../../utils/status";

interface StatusBadgeProps {
  meta?: StatusMeta;
  /** Shown when `meta` is missing (unknown status from the API). */
  fallback?: string;
  showIcon?: boolean;
  className?: string;
}

export default function StatusBadge({ meta, fallback = "Unknown", showIcon = true, className = "" }: StatusBadgeProps) {
  const Icon = meta?.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
        meta?.tone ?? "bg-ink-100 text-ink-500"
      } ${className}`}
    >
      {showIcon && Icon && <Icon size={13} strokeWidth={2.25} aria-hidden="true" />}
      {meta?.label ?? fallback}
    </span>
  );
}
