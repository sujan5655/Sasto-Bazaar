"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, PackageOpen } from "lucide-react";
import { useApi } from "../../../../hooks/useApi";
import { EmptyState, ErrorState } from "../../../../components/ui/States";
import { ListSkeleton } from "../../../../components/Skeletons";
import ProductImage from "../../../../components/ProductImage";
import { OrderBadges } from "../../../../components/account/OrderParts";
import { formatDate, formatPrice } from "../../../../utils/format";
import { ORDER_STATUS } from "../../../../utils/status";
import type { Order, OrderStatus } from "../../../../types";

const FILTERS: ("all" | OrderStatus)[] = ["all", "pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];

export default function OrdersPage() {
  const [filter, setFilter] = useState<"all" | OrderStatus>("all");
  const { data, loading, error, reload } = useApi<Order[]>("/api/orders/", { status: filter === "all" ? undefined : filter });

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Order history</h1>
      <p className="mt-1 text-ink-500">Track, review and cancel your orders.</p>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter orders by status">
        {FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${filter === f ? "bg-ink text-white" : "bg-white hover:bg-ink-100"}`}
          >
            {f === "all" ? "All orders" : ORDER_STATUS[f].label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {loading ? (
          <ListSkeleton rows={4} className="h-32" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data || data.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title={filter === "all" ? "No orders yet" : `No ${ORDER_STATUS[filter].label.toLowerCase()} orders`}
            description={filter === "all" ? "When you place an order it will show up here." : "Try another status filter."}
            action={filter === "all" ? <Link href="/" className="inline-flex h-11 items-center rounded-full bg-marigold px-6 text-sm font-semibold text-ink hover:bg-marigold-600">Start shopping</Link> : undefined}
          />
        ) : (
          <ul className="space-y-4">
            {data.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.order_number}`} className="group block rounded-3xl bg-white p-5 transition hover:shadow-lg hover:shadow-ink/5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-lg font-bold">{o.order_number}</p>
                      <p className="text-sm text-ink-500">{formatDate(o.created_at)} · {o.item_count} {o.item_count === 1 ? "item" : "items"}</p>
                    </div>
                    <OrderBadges order={o} />
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-4">
                    <div className="flex -space-x-2">
                      {o.items.slice(0, 4).map((i) => (
                        <span key={i.id} className="h-12 w-12 overflow-hidden rounded-xl border-2 border-white bg-ink-100">
                          <ProductImage src={i.product_image} alt={i.product_name} className="h-full w-full object-contain p-1 mix-blend-multiply" />
                        </span>
                      ))}
                      {o.items.length > 4 && <span className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-white bg-ink-100 text-xs font-bold">+{o.items.length - 4}</span>}
                    </div>
                    <p className="flex items-center gap-1 font-display text-lg font-bold">
                      {formatPrice(o.total_price)}
                      <ChevronRight size={18} className="text-ink-300 transition group-hover:translate-x-0.5" />
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
