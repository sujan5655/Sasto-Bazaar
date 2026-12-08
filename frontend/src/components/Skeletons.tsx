export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4"
      aria-busy="true"
      aria-label="Loading products"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[4/5] rounded-2xl" />
          <div className="skeleton mt-3 h-4 w-3/4 rounded-full" />
          <div className="skeleton mt-2 h-4 w-1/3 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div
      className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-2 lg:gap-16"
      aria-busy="true"
      aria-label="Loading product"
    >
      <div className="skeleton aspect-square rounded-[2rem]" />
      <div className="space-y-4 py-4">
        <div className="skeleton h-4 w-32 rounded-full" />
        <div className="skeleton h-10 w-3/4 rounded-xl" />
        <div className="skeleton h-8 w-40 rounded-xl" />
        <div className="skeleton mt-6 h-4 w-full rounded-full" />
        <div className="skeleton h-4 w-full rounded-full" />
        <div className="skeleton h-4 w-2/3 rounded-full" />
        <div className="skeleton mt-8 h-14 w-full rounded-full" />
      </div>
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div
      className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[1fr_22rem]"
      aria-busy="true"
      aria-label="Loading your cart"
    >
      <div className="space-y-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex gap-4 border-b border-ink-100 pb-5">
            <div className="skeleton h-24 w-24 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-3 py-2">
              <div className="skeleton h-4 w-1/2 rounded-full" />
              <div className="skeleton h-4 w-1/4 rounded-full" />
            </div>
          </div>
        ))}
      </div>
      <div className="skeleton h-64 rounded-3xl" />
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-xl ${className}`} aria-hidden="true" />;
}

export function CardGridSkeleton({ count = 4, className = "h-28" }: { count?: number; className?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`skeleton rounded-3xl ${className}`} />
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 4, className = "h-20" }: { rows?: number; className?: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={`skeleton rounded-2xl ${className}`} />
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-ink-100" aria-busy="true" aria-label="Loading table">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-5 py-4">
          {Array.from({ length: cols }).map((_, c) => (
            <div key={c} className={`skeleton h-4 rounded-full ${c === 0 ? "w-1/4" : "flex-1"}`} />
          ))}
        </div>
      ))}
    </div>
  );
}
