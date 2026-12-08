import type { ReactNode } from "react";
import { CircleAlert, type LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = "",
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto flex max-w-sm flex-col items-center px-4 py-14 text-center ${className}`}>
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ink-100 text-ink-500">
        <Icon size={28} strokeWidth={1.75} />
      </span>
      <h3 className="mt-4 text-lg font-bold">{title}</h3>
      {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={`mx-auto flex max-w-sm flex-col items-center px-4 py-14 text-center ${className}`}>
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rhodo-100 text-rhodo">
        <CircleAlert size={28} />
      </span>
      <h3 className="mt-4 text-lg font-bold">Something went wrong</h3>
      <p className="mt-1 text-sm text-ink-500">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 h-11 rounded-full bg-ink px-6 text-sm font-semibold text-white transition hover:bg-ink-700"
        >
          Try again
        </button>
      )}
    </div>
  );
}
