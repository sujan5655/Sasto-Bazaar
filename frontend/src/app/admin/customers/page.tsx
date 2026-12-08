"use client";

import Link from "next/link";
import { Users } from "lucide-react";
import { useAdminList } from "../../../hooks/useAdminList";
import { ActiveBadge, Card, FilterChips, PageHeader, SearchInput, TableWrap, selectClass, td, th, trClass } from "../../../components/admin/ui";
import Pagination from "../../../components/ui/Pagination";
import { EmptyState, ErrorState } from "../../../components/ui/States";
import { TableSkeleton } from "../../../components/Skeletons";
import { formatDate, formatPrice } from "../../../utils/format";
import type { AdminCustomer } from "../../../types";

export default function AdminCustomers() {
  const list = useAdminList<AdminCustomer>("/api/admin/customers/", { status: "", ordering: "" });
  const rows = list.data?.results ?? [];
  return (
    <div>
      <PageHeader title="Customers" description="Registered shoppers and their activity." />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
          <SearchInput value={list.filters.q} onChange={(v) => list.setFilter("q", v)} placeholder="Search name, username, email" className="w-full sm:w-72" />
          <FilterChips label="Account status" value={list.filters.status} onChange={(v) => list.setFilter("status", v)} options={[{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }]} />
          <select aria-label="Sort" className={`${selectClass} ml-auto`} value={list.filters.ordering} onChange={(e) => list.setFilter("ordering", e.target.value)}>
            <option value="">Newest members</option><option value="oldest">Oldest members</option><option value="spent">Top spenders</option><option value="orders">Most orders</option><option value="name">Username A–Z</option>
          </select>
        </div>
        {list.loading ? <TableSkeleton cols={6} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
          <EmptyState icon={Users} title="No customers found" description="Try a different search or filter." />
        ) : (
          <>
            <TableWrap>
              <thead><tr><th className={th}>Customer</th><th className={th}>Phone</th><th className={th}>Orders</th><th className={th}>Total spent</th><th className={th}>Joined</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className={trClass}>
                    <td className={td}>
                      <Link href={`/admin/customers/${c.id}`} className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink font-display text-sm font-bold text-marigold">{c.username.charAt(0).toUpperCase()}</span>
                        <span><span className="block font-semibold hover:underline">{`${c.first_name} ${c.last_name}`.trim() || c.username}</span><span className="text-xs text-ink-500">{c.email || `@${c.username}`}</span></span>
                      </Link>
                    </td>
                    <td className={`${td} text-ink-500`}>{c.phone || "—"}</td>
                    <td className={`${td} tabular-nums`}>{c.order_count}</td>
                    <td className={`${td} font-semibold tabular-nums`}>{formatPrice(c.total_spent)}</td>
                    <td className={`${td} text-ink-500`}>{formatDate(c.date_joined)}</td>
                    <td className={td}><ActiveBadge active={c.is_active} /></td>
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
