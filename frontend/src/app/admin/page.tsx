"use client";

import Link from "next/link";
import { useState } from "react";
import { Banknote, ClipboardList, MessageSquareText, Package, ShoppingBag, TriangleAlert, Users, Wallet } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import { AreaChart, BarChart } from "../../components/admin/Charts";
import { Card, FilterChips, PageHeader, StatCard, TableWrap, td, th, trClass } from "../../components/admin/ui";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { CardGridSkeleton, Skeleton } from "../../components/Skeletons";
import { formatDate, formatNumber, formatPrice } from "../../utils/format";
import { ORDER_STATUS, PAYMENT_STATUS, STOCK_STATUS } from "../../utils/status";
import type { DashboardData, OrderStatus } from "../../types";

export default function Dashboard() {
  const { data, loading, error, reload } = useApi<DashboardData>("/api/admin/dashboard/");
  const [metric, setMetric] = useState<"revenue" | "orders">("revenue");
  const [view, setView] = useState<"chart" | "table">("chart");

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <PageHeader title="Dashboard" />
        <CardGridSkeleton count={6} className="h-36" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  }
  if (error || !data) return <ErrorState message={error ?? "Could not load the dashboard."} onRetry={reload} />;

  const daily = data.sales_chart.map((d) => ({ label: d.date, value: Number(metric === "revenue" ? d.revenue : d.orders), detail: metric === "revenue" ? `${d.orders} orders` : formatPrice(d.revenue) }));
  const monthly = data.monthly_revenue.map((m) => ({ label: m.month, value: Number(m.revenue), detail: `${m.orders} orders` }));
  const statuses = (Object.keys(data.status_breakdown) as OrderStatus[]);
  const totalOrders = Math.max(1, data.total_orders);
  const maxUnits = Math.max(1, ...data.best_sellers.map((b) => b.units));

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="How the store is performing." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total revenue" value={formatPrice(data.total_revenue)} icon={Wallet} tone="bg-marigold-100 text-ink" delta={data.revenue_change_pct} sub={`${formatPrice(data.revenue_30d)} in the last 30 days`} />
        <StatCard label="Total orders" value={formatNumber(data.total_orders)} icon={ShoppingBag} tone="bg-sky-100 text-sky" delta={data.orders_change_pct} sub={`${data.orders_30d} in the last 30 days`} href="/admin/orders" />
        <StatCard label="Customers" value={formatNumber(data.total_customers)} icon={Users} tone="bg-leaf-100 text-leaf" href="/admin/customers" />
        <StatCard label="Products" value={formatNumber(data.total_products)} icon={Package} tone="bg-ink-100 text-ink" sub={`${data.active_products} active`} href="/admin/products" />
        <StatCard label="Pending orders" value={formatNumber(data.pending_orders)} icon={ClipboardList} tone="bg-marigold-100 text-amber-ink" href="/admin/orders?status=pending" />
        <StatCard label="Low-stock products" value={formatNumber(data.low_stock_count)} icon={TriangleAlert} tone="bg-rhodo-100 text-rhodo" href="/admin/inventory?stock=low" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Collected revenue (paid)", value: formatPrice(data.collected_revenue), icon: Banknote },
          { label: "Average order value", value: formatPrice(data.average_order_value), icon: Wallet },
          { label: "Reviews awaiting moderation", value: data.pending_reviews, icon: MessageSquareText, href: "/admin/reviews?status=pending" },
        ].map(({ label, value, icon: Icon, href }) => {
          const inner = <div className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white px-5 py-4"><Icon size={20} className="text-ink-500" /><div><p className="font-display text-lg font-bold tabular-nums">{value}</p><p className="text-xs text-ink-500">{label}</p></div></div>;
          return href ? <Link key={label} href={href}>{inner}</Link> : <div key={label}>{inner}</div>;
        })}
      </div>

      <Card
        title="Sales performance · last 30 days"
        action={
          <div className="flex flex-wrap gap-2">
            <FilterChips label="Metric" value={metric} onChange={setMetric} options={[{ value: "revenue", label: "Revenue" }, { value: "orders", label: "Orders" }]} />
            <FilterChips label="View" value={view} onChange={setView} options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />
          </div>
        }
      >
        <div className="p-5">
          {view === "chart" ? (
            <AreaChart data={daily} title={`Daily ${metric} for the last 30 days`} money={metric === "revenue"} unit="orders" />
          ) : (
            <div className="max-h-72 overflow-y-auto">
              <TableWrap>
                <thead><tr><th className={th}>Date</th><th className={th}>Revenue</th><th className={th}>Orders</th></tr></thead>
                <tbody>{[...data.sales_chart].reverse().map((d) => <tr key={d.date} className={trClass}><td className={td}>{formatDate(d.date)}</td><td className={td}>{formatPrice(d.revenue)}</td><td className={td}>{d.orders}</td></tr>)}</tbody>
              </TableWrap>
            </div>
          )}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Monthly revenue"><div className="p-5"><BarChart data={monthly} title="Revenue per month for the last 12 months" /></div></Card>
        <Card title="Orders by status">
          <ul className="space-y-3 p-5">
            {statuses.map((s) => {
              const n = data.status_breakdown[s];
              return (
                <li key={s} className="flex items-center gap-3">
                  <span className="w-32 shrink-0"><StatusBadge meta={ORDER_STATUS[s]} /></span>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-100"><span className="block h-full rounded-full bg-ink-700 transition-all duration-700" style={{ width: `${(n / totalOrders) * 100}%` }} /></span>
                  <span className="w-8 text-right text-sm font-semibold tabular-nums">{n}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Best-selling products">
          {data.best_sellers.length === 0 ? <EmptyState icon={Package} title="No sales yet" description="Best sellers appear after the first orders." /> : (
            <ol className="space-y-4 p-5">
              {data.best_sellers.map((b, i) => (
                <li key={b.product_id} className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-sm font-bold">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/products/${b.product_id}`} className="block truncate text-sm font-semibold hover:underline">{b.product_name}</Link>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink-100"><span className="block h-full rounded-full bg-marigold" style={{ width: `${(b.units / maxUnits) * 100}%` }} /></span>
                  </div>
                  <div className="text-right text-sm"><p className="font-semibold tabular-nums">{b.units} sold</p><p className="text-xs text-ink-500">{formatPrice(b.revenue)}</p></div>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title="Low-stock products" action={<Link href="/admin/inventory" className="text-sm font-semibold underline-offset-4 hover:underline">Inventory</Link>}>
          {data.low_stock.length === 0 ? <EmptyState icon={Package} title="Stock levels look healthy" /> : (
            <ul className="divide-y divide-ink-100">
              {data.low_stock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <Link href={`/admin/products/${p.id}`} className="min-w-0 truncate text-sm font-semibold hover:underline">{p.name}</Link>
                  <span className="flex items-center gap-3 text-sm"><span className="tabular-nums text-ink-500">{p.available_stock} left</span><StatusBadge meta={STOCK_STATUS[p.stock_status]} showIcon={false} /></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Recent orders" action={<Link href="/admin/orders" className="text-sm font-semibold underline-offset-4 hover:underline">View all</Link>}>
        {data.recent_orders.length === 0 ? <EmptyState icon={ShoppingBag} title="No orders yet" /> : (
          <TableWrap>
            <thead><tr><th className={th}>Order</th><th className={th}>Customer</th><th className={th}>Date</th><th className={th}>Total</th><th className={th}>Status</th><th className={th}>Payment</th></tr></thead>
            <tbody>
              {data.recent_orders.map((o) => (
                <tr key={o.id} className={trClass}>
                  <td className={td}><Link href={`/admin/orders/${o.order_number}`} className="font-semibold hover:underline">{o.order_number}</Link></td>
                  <td className={td}>{o.contact_name || o.customer?.username || "—"}</td>
                  <td className={`${td} text-ink-500`}>{formatDate(o.created_at)}</td>
                  <td className={`${td} font-semibold tabular-nums`}>{formatPrice(o.total_price)}</td>
                  <td className={td}><StatusBadge meta={ORDER_STATUS[o.status]} /></td>
                  <td className={td}><StatusBadge meta={PAYMENT_STATUS[o.payment_status]} showIcon={false} /></td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}
