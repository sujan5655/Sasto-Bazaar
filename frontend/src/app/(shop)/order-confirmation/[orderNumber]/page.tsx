"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { CircleCheck, ClipboardList, PackageCheck, Truck } from "lucide-react";
import PrivateRouter from "../../../../components/PrivateRouter";
import { useApi } from "../../../../hooks/useApi";
import { ErrorState } from "../../../../components/ui/States";
import { Skeleton } from "../../../../components/Skeletons";
import { OrderBadges, OrderItemsList, OrderTotals, ShippingInfo } from "../../../../components/account/OrderParts";
import { formatDateTime } from "../../../../utils/format";
import type { Order } from "../../../../types";

const NEXT_STEPS = [
  { icon: ClipboardList, title: "We confirm your order", text: "Our team reviews it and you can follow every step from your account." },
  { icon: Truck, title: "We ship it", text: "You will see the status change to Shipped when it is on its way." },
  { icon: PackageCheck, title: "Pay on delivery", text: "Pay in cash when your order arrives at your door." },
];

function Confirmation() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const { data: order, loading, error, reload } = useApi<Order>(`/api/orders/${orderNumber}/`);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12" aria-busy="true">
        <Skeleton className="mx-auto h-20 w-20 rounded-full" />
        <Skeleton className="mx-auto mt-6 h-10 w-2/3" />
        <Skeleton className="mt-10 h-72 rounded-[2rem]" />
      </div>
    );
  }
  if (error || !order) return <ErrorState message={error ?? "Order not found."} onRetry={reload} className="py-24" />;

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 lg:py-16">
      <div className="text-center">
        <span className="mx-auto flex h-20 w-20 animate-pop items-center justify-center rounded-full bg-leaf-100 text-leaf">
          <CircleCheck size={40} />
        </span>
        <h1 className="mt-6 text-4xl font-extrabold">Thank you, your order is placed!</h1>
        <p className="mt-2 text-ink-500">A confirmation was recorded for {order.contact_email || "your account"}.</p>
        <p className="mt-5 inline-flex flex-col rounded-2xl bg-white px-6 py-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-500">Order number</span>
          <span className="font-display text-2xl font-extrabold tracking-wide">{order.order_number}</span>
        </p>
      </div>

      <section className="mt-10 rounded-[2rem] bg-white p-6 sm:p-8" aria-label="Order details">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-500">Placed {formatDateTime(order.created_at)}</p>
          <OrderBadges order={order} />
        </div>
        <div className="mt-2"><OrderItemsList order={order} /></div>
        <div className="mt-2 border-t border-ink-100 pt-5"><OrderTotals order={order} /></div>
        <div className="mt-6 grid gap-6 border-t border-ink-100 pt-5 sm:grid-cols-2">
          <div><h2 className="mb-2 font-sans text-sm font-bold tracking-normal">Shipping to</h2><ShippingInfo order={order} /></div>
          <div><h2 className="mb-2 font-sans text-sm font-bold tracking-normal">Payment</h2><p className="text-sm text-ink-500">Cash on Delivery — pay when it arrives.</p></div>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="next-h">
        <h2 id="next-h" className="text-xl font-bold">What happens next</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {NEXT_STEPS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-3xl bg-ink-100 p-5">
              <Icon size={22} />
              <p className="mt-3 font-semibold">{title}</p>
              <p className="mt-1 text-sm text-ink-500">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href={`/account/orders/${order.order_number}`} className="inline-flex h-12 items-center rounded-full bg-ink px-7 text-sm font-semibold text-white hover:bg-ink-700">Track your order</Link>
        <Link href="/" className="inline-flex h-12 items-center rounded-full bg-marigold px-7 text-sm font-semibold text-ink hover:bg-marigold-600">Continue shopping</Link>
      </div>
    </div>
  );
}

export default function Page() {
  return <PrivateRouter><Confirmation /></PrivateRouter>;
}
