"use client";

import Link from "next/link";
import { ChevronRight, Clock, Heart, MapPin, Package, Star, Wallet } from "lucide-react";
import { useApi } from "../../../hooks/useApi";
import { useAppSelector } from "../../../store/hooks";
import { ErrorState } from "../../../components/ui/States";
import { CardGridSkeleton, ListSkeleton } from "../../../components/Skeletons";
import StatusBadge from "../../../components/ui/StatusBadge";
import { ORDER_STATUS } from "../../../utils/status";
import { formatDate, formatPrice, timeAgo } from "../../../utils/format";
import type { AccountSummary } from "../../../types";

export default function AccountOverview() {
  const { data, loading, error, reload } = useApi<AccountSummary>("/api/account/summary/");
  const wishlistCount = useAppSelector((s) => s.wishlist.ids.length);

  if (loading) return <div className="space-y-6"><CardGridSkeleton count={4} /><ListSkeleton rows={3} /></div>;
  if (error || !data) return <ErrorState message={error ?? "Could not load your account."} onRetry={reload} />;

  const name = data.user.first_name || data.user.username;
  const stats = [
    { label: "Total orders", value: data.total_orders, icon: Package, tint: "bg-ink-100", href: "/account/orders" },
    { label: "Active orders", value: data.active_orders, icon: Clock, tint: "bg-marigold-100", href: "/account/orders" },
    { label: "Total spent", value: formatPrice(data.total_spent), icon: Wallet, tint: "bg-leaf-100", href: "/account/orders" },
    { label: "Wishlist", value: wishlistCount, icon: Heart, tint: "bg-rhodo-100", href: "/account/wishlist" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold">Hello, {name}</h1>
        <p className="mt-1 text-ink-500">Member since {formatDate(data.user.date_joined)}</p>
      </div>

      <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tint, href }) => (
          <li key={label}>
            <Link href={href} className="block rounded-3xl bg-white p-5 transition hover:shadow-lg hover:shadow-ink/5">
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${tint}`}><Icon size={20} /></span>
              <p className="mt-4 font-display text-2xl font-extrabold">{value}</p>
              <p className="text-sm text-ink-500">{label}</p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <section className="rounded-3xl bg-white p-5 sm:p-7" aria-labelledby="recent-h">
          <div className="flex items-center justify-between">
            <h2 id="recent-h" className="text-lg font-bold">Recent orders</h2>
            <Link href="/account/orders" className="text-sm font-semibold underline-offset-4 hover:underline">View all</Link>
          </div>
          {data.recent_orders.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-500">No orders yet. <Link href="/" className="font-semibold text-ink underline">Start shopping</Link></p>
          ) : (
            <ul className="mt-3 divide-y divide-ink-100">
              {data.recent_orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/account/orders/${o.order_number}`} className="group flex flex-wrap items-center justify-between gap-3 py-4">
                    <div>
                      <p className="font-semibold">{o.order_number}</p>
                      <p className="text-sm text-ink-500">{formatDate(o.created_at)} · {o.item_count} items</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge meta={ORDER_STATUS[o.status]} />
                      <span className="font-display font-bold">{formatPrice(o.total_price)}</span>
                      <ChevronRight size={16} className="text-ink-300 transition group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-3xl bg-white p-5 sm:p-7" aria-labelledby="prof-h">
            <h2 id="prof-h" className="text-lg font-bold">Profile</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div><dt className="text-ink-500">Username</dt><dd className="font-semibold">{data.user.username}</dd></div>
              <div><dt className="text-ink-500">Email</dt><dd className="font-semibold">{data.user.email || "Not set"}</dd></div>
              <div><dt className="text-ink-500">Phone</dt><dd className="font-semibold">{data.user.phone || "Not set"}</dd></div>
            </dl>
            <Link href="/account/profile" className="mt-4 inline-block text-sm font-semibold underline-offset-4 hover:underline">Edit profile</Link>
          </section>
          <section className="rounded-3xl bg-white p-5 sm:p-7" aria-labelledby="act-h">
            <h2 id="act-h" className="text-lg font-bold">Recent activity</h2>
            <ul className="mt-3 space-y-3 text-sm">
              {data.recent_orders.slice(0, 3).map((o) => (
                <li key={o.id} className="flex items-start gap-2.5">
                  <Package size={16} className="mt-0.5 shrink-0 text-ink-500" />
                  <span>Order <span className="font-semibold">{o.order_number}</span> is {o.status_display.toLowerCase()}<span className="block text-xs text-ink-500">{timeAgo(o.updated_at)}</span></span>
                </li>
              ))}
              <li className="flex items-center gap-2.5"><MapPin size={16} className="shrink-0 text-ink-500" />{data.address_count} saved {data.address_count === 1 ? "address" : "addresses"}</li>
              <li className="flex items-center gap-2.5"><Star size={16} className="shrink-0 text-ink-500" />{data.review_count} {data.review_count === 1 ? "review" : "reviews"} written</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
