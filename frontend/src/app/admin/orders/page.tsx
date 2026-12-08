"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ShoppingBag } from "lucide-react";
import { useAdminList } from "../../../hooks/useAdminList";
import { Card, FilterChips, PageHeader, SearchInput, TableWrap, selectClass, td, th, trClass } from "../../../components/admin/ui";
import StatusBadge from "../../../components/ui/StatusBadge";
import Pagination from "../../../components/ui/Pagination";
import { EmptyState, ErrorState } from "../../../components/ui/States";
import { TableSkeleton } from "../../../components/Skeletons";
import { formatDateTime, formatPrice } from "../../../utils/format";
import { ORDER_STATUS, PAYMENT_STATUS } from "../../../utils/status";
import type { AdminOrder } from "../../../types";

const STATUS_OPTIONS = [{ value: "", label: "All" }, ...Object.entries(ORDER_STATUS).map(([value, m]) => ({ value, label: m.label }))];

export default function AdminOrders() {
  const list = useAdminList<AdminOrder>("/api/admin/orders/", { status: "", payment_status: "", date_from: "", date_to: "", ordering: "" });
  const { filters, setFilter } = list;

  // honour ?status=pending from dashboard links
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("status");
    if (s) setFilter("status", s);
  }, [setFilter]);

  const rows = list.data?.results ?? [];
  return (
    <div>
      <PageHeader title="Orders" description="Review, filter and fulfil customer orders." />
      <Card>
        <div className="space-y-3 border-b border-ink-100 p-4">
          <FilterChips label="Order status" options={STATUS_OPTIONS} value={filters.status} onChange={(v) => setFilter("status", v)} />
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={filters.q} onChange={(v) => setFilter("q", v)} placeholder="Order no., customer, email, phone" className="w-full sm:w-72" />
            <select aria-label="Payment status" className={selectClass} value={filters.payment_status} onChange={(e) => setFilter("payment_status", e.target.value)}>
              <option value="">Any payment</option>{Object.entries(PAYMENT_STATUS).map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm text-ink-500">From <input type="date" className={selectClass} value={filters.date_from} onChange={(e) => setFilter("date_from", e.target.value)} /></label>
            <label className="flex items-center gap-2 text-sm text-ink-500">To <input type="date" className={selectClass} value={filters.date_to} onChange={(e) => setFilter("date_to", e.target.value)} /></label>
            <select aria-label="Sort" className={selectClass} value={filters.ordering} onChange={(e) => setFilter("ordering", e.target.value)}>
              <option value="">Newest first</option><option value="oldest">Oldest first</option><option value="-total">Highest total</option><option value="total">Lowest total</option>
            </select>
          </div>
        </div>
        {list.loading ? <TableSkeleton cols={7} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
          <EmptyState icon={ShoppingBag} title="No orders match" description="Adjust the filters or search term." />
        ) : (
          <>
            <TableWrap>
              <thead><tr><th className={th}>Order</th><th className={th}>Customer</th><th className={th}>Placed</th><th className={th}>Items</th><th className={th}>Total</th><th className={th}>Status</th><th className={th}>Payment</th></tr></thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className={trClass}>
                    <td className={td}><Link href={`/admin/orders/${o.order_number}`} className="font-semibold hover:underline">{o.order_number}</Link></td>
                    <td className={td}><span className="block">{o.contact_name || o.customer?.username || "—"}</span><span className="text-xs text-ink-500">{o.customer?.username}</span></td>
                    <td className={`${td} whitespace-nowrap text-ink-500`}>{formatDateTime(o.created_at)}</td>
                    <td className={`${td} tabular-nums`}>{o.item_count}</td>
                    <td className={`${td} font-semibold tabular-nums`}>{formatPrice(o.total_price)}</td>
                    <td className={td}><StatusBadge meta={ORDER_STATUS[o.status]} /></td>
                    <td className={td}><StatusBadge meta={PAYMENT_STATUS[o.payment_status]} showIcon={false} /></td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
          </>
        )}
      </Card>
    </div>
  );
}
