"use client";

import { useEffect, useId, type ReactNode } from "react";
import { Search, TrendingDown, TrendingUp, X, type LucideIcon } from "lucide-react";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const adminCard = "rounded-2xl border border-ink-100 bg-white shadow-sm shadow-ink/[0.03]";

export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`${adminCard} ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <h2 className="font-sans text-base font-bold tracking-normal">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatCard({
  label, value, icon: Icon, tone = "bg-ink-100 text-ink", delta, sub, href,
}: { label: string; value: ReactNode; icon: LucideIcon; tone?: string; delta?: number | null; sub?: string; href?: string }) {
  const body = (
    <div className={`${adminCard} h-full p-5 transition ${href ? "hover:-translate-y-0.5 hover:shadow-lg hover:shadow-ink/5" : ""}`}>
      <div className="flex items-start justify-between">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={19} /></span>
        {delta !== undefined && delta !== null && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${delta >= 0 ? "bg-leaf-100 text-leaf" : "bg-rhodo-100 text-rhodo"}`}>
            {delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {Math.abs(delta)}%
          </span>
        )}
      </div>
      <p className="mt-4 font-display text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-sm text-ink-500">{label}</p>
      {sub && <p className="mt-1 text-xs text-ink-500">{sub}</p>}
    </div>
  );
  return href ? <a href={href} className="block">{body}</a> : body;
}

export function SearchInput({ value, onChange, placeholder = "Search…", className = "" }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 w-full rounded-xl border border-ink-200 bg-white pl-10 pr-3 text-sm outline-none transition placeholder:text-ink-300 focus:border-ink focus:ring-2 focus:ring-marigold/60"
      />
    </div>
  );
}

export function FilterChips<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${value === o.value ? "bg-ink text-white" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:ring-ink"}`}
        >
          {o.label}{o.count !== undefined && <span className="ml-1.5 opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const selectClass = "h-10 rounded-xl border border-ink-200 bg-white px-3 text-sm font-medium outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60";

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? "bg-leaf" : "bg-ink-200"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[1.375rem]" : "left-0.5"}`} />
    </button>
  );
}

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-ink/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby={id} className={`relative flex max-h-[92vh] w-full animate-dialog-in flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl ${wide ? "max-w-3xl" : "max-w-xl"}`}>
        <header className="flex items-center justify-between border-b border-ink-100 px-6 py-4">
          <h2 id={id} className="font-sans text-lg font-bold tracking-normal">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-ink-100"><X size={18} /></button>
        </header>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

/** Responsive table wrapper: scrolls horizontally on small screens. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-left text-sm">{children}</table></div>;
}
export const th = "whitespace-nowrap px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink-500";
export const td = "px-5 py-3.5 align-middle";
export const trClass = "border-t border-ink-100 transition hover:bg-ink-50/60";

export function IconButton({ label, onClick, children, tone = "default", href, disabled }: { label: string; onClick?: () => void; children: ReactNode; tone?: "default" | "danger"; href?: string; disabled?: boolean }) {
  const cls = `inline-flex h-9 w-9 items-center justify-center rounded-lg transition disabled:opacity-40 ${tone === "danger" ? "text-rhodo hover:bg-rhodo-100" : "text-ink-700 hover:bg-ink-100"}`;
  return href ? (
    <a href={href} aria-label={label} title={label} className={cls}>{children}</a>
  ) : (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={cls}>{children}</button>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-leaf-100 text-leaf" : "bg-ink-100 text-ink-500"}`}>{active ? "Active" : "Deactivated"}</span>;
}
