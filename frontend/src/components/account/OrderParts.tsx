import Link from "next/link";
import { Check, CircleX } from "lucide-react";
import ProductImage from "../ProductImage";
import StatusBadge from "../ui/StatusBadge";
import { ORDER_STATUS, ORDER_STEPS, PAYMENT_STATUS } from "../../utils/status";
import { formatDateTime, formatPrice } from "../../utils/format";
import type { Order, OrderHistoryEntry, OrderStatus } from "../../types";

export function OrderItemsList({ order }: { order: Order }) {
  return (
    <ul className="divide-y divide-ink-100">
      {order.items.map((item) => (
        <li key={item.id} className="flex items-center gap-4 py-4">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-100">
            <ProductImage src={item.product_image} alt={item.product_name} className="h-full w-full object-contain p-1.5 mix-blend-multiply" />
          </div>
          <div className="min-w-0 flex-1">
            {item.product ? (
              <Link href={`/product/${item.product}`} className="line-clamp-2 font-semibold hover:underline">{item.product_name}</Link>
            ) : (
              <p className="line-clamp-2 font-semibold">{item.product_name || "Removed product"}</p>
            )}
            {item.variant_name && <p className="text-sm text-ink-500">{item.variant_name}</p>}
            <p className="text-sm text-ink-500">{item.quantity} × {formatPrice(item.price)}</p>
          </div>
          <p className="font-display font-bold">{formatPrice(item.subtotal)}</p>
        </li>
      ))}
    </ul>
  );
}

export function OrderTotals({ order }: { order: Order }) {
  const discount = Number(order.discount_amount);
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between text-ink-500"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal)}</dd></div>
      {discount > 0 && (
        <div className="flex justify-between text-leaf"><dt>Discount{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt><dd>− {formatPrice(discount)}</dd></div>
      )}
      <div className="flex justify-between text-ink-500"><dt>Shipping{order.delivery_method_name ? ` · ${order.delivery_method_name}` : ""}</dt><dd>{Number(order.shipping_charge) === 0 ? "Free" : formatPrice(order.shipping_charge)}</dd></div>
      <div className="flex items-baseline justify-between border-t border-ink-100 pt-3">
        <dt className="text-base font-bold">Total</dt>
        <dd className="font-display text-2xl font-extrabold">{formatPrice(order.total_price)}</dd>
      </div>
    </dl>
  );
}

export function ShippingInfo({ order }: { order: Order }) {
  if (!order.shipping_address) {
    return <p className="text-sm text-ink-500">No shipping details were recorded for this order.</p>;
  }
  return (
    <address className="text-sm not-italic leading-relaxed text-ink-500">
      <span className="font-semibold text-ink">{order.contact_name}</span><br />
      {order.shipping_address}<br />
      {order.shipping_city}, {order.shipping_state} {order.shipping_postal_code}<br />
      {order.shipping_country}<br />
      {order.contact_phone}{order.contact_email ? ` · ${order.contact_email}` : ""}
    </address>
  );
}

export function OrderBadges({ order }: { order: Pick<Order, "status" | "payment_status"> }) {
  return (
    <span className="flex flex-wrap gap-2">
      <StatusBadge meta={ORDER_STATUS[order.status]} />
      <StatusBadge meta={PAYMENT_STATUS[order.payment_status]} showIcon={false} />
    </span>
  );
}

/** Horizontal/vertical tracker with a timestamp per reached step, plus a cancelled branch. */
export function OrderTimeline({ status, history }: { status: OrderStatus; history: OrderHistoryEntry[] }) {
  const at = (s: OrderStatus) => history.find((h) => h.status === s)?.created_at;
  if (status === "cancelled") {
    const entry = history.find((h) => h.status === "cancelled");
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-rhodo-100 p-4 text-rhodo">
        <CircleX size={22} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">This order was cancelled</p>
          <p className="text-sm">{entry ? formatDateTime(entry.created_at) : ""}{entry?.note ? ` · ${entry.note}` : ""}</p>
        </div>
      </div>
    );
  }
  const current = ORDER_STEPS.indexOf(status);
  return (
    <ol className="grid gap-5 sm:grid-cols-5 sm:gap-2" aria-label="Order progress">
      {ORDER_STEPS.map((s, i) => {
        const reached = i <= current;
        const Icon = ORDER_STATUS[s].icon;
        return (
          <li key={s} className="relative flex items-center gap-3 sm:flex-col sm:text-center" aria-current={i === current ? "step" : undefined}>
            {i < ORDER_STEPS.length - 1 && (
              <span className={`absolute left-5 top-10 h-[calc(100%-1rem)] w-0.5 sm:left-[calc(50%+1.5rem)] sm:top-5 sm:h-0.5 sm:w-[calc(100%-3rem)] ${i < current ? "bg-leaf" : "bg-ink-100"}`} aria-hidden="true" />
            )}
            <span className={`z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${reached ? (i === current && s !== "delivered" ? "bg-ink text-marigold" : "bg-leaf text-white") : "bg-ink-100 text-ink-300"}`}>
              {reached && (i < current || s === "delivered") ? <Check size={18} /> : Icon ? <Icon size={18} /> : null}
            </span>
            <span>
              <span className={`block text-sm font-semibold ${reached ? "" : "text-ink-300"}`}>{ORDER_STATUS[s].label}</span>
              <span className="block text-xs text-ink-500">{at(s) ? formatDateTime(at(s)) : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
