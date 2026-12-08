"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Ban, LoaderCircle } from "lucide-react";
import { useApi } from "../../../../hooks/useApi";
import { useToast } from "../../../../hooks/useToast";
import { api } from "../../../../utils/api";
import { Card, PageHeader } from "../../../../components/admin/ui";
import StatusBadge from "../../../../components/ui/StatusBadge";
import ConfirmDialog from "../../../../components/ui/ConfirmDialog";
import { ErrorState } from "../../../../components/ui/States";
import { Skeleton } from "../../../../components/Skeletons";
import { inputClass, primaryButton } from "../../../../components/ui/FormField";
import ProductImage from "../../../../components/ProductImage";
import { formatDateTime, formatPrice } from "../../../../utils/format";
import { ORDER_STATUS, PAYMENT_STATUS } from "../../../../utils/status";
import type { AdminOrder, OrderStatus } from "../../../../types";

export default function AdminOrderDetail() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const toast = useToast();
  const { data: order, setData, loading, error, reload } = useApi<AdminOrder>(`/api/admin/orders/${orderNumber}/`);
  const [next, setNext] = useState<OrderStatus | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");

  const update = async (status: OrderStatus, noteText: string) => {
    setBusy(true);
    try {
      setData(await api.post<AdminOrder>(`/api/admin/orders/${orderNumber}/status/`, { status, note: noteText }));
      toast.success(`Order marked ${ORDER_STATUS[status].label.toLowerCase()}`);
      setNext(""); setNote(""); setCancelling(false); setReason("");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64 rounded-2xl" /></div>;
  if (error || !order) return <ErrorState message={error ?? "Order not found."} onRetry={reload} />;

  const forward = order.allowed_transitions.filter((s) => s !== "cancelled");
  const canCancel = order.allowed_transitions.includes("cancelled");
  const discount = Number(order.discount_amount);

  return (
    <div>
      <Link href="/admin/orders" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink"><ArrowLeft size={15} /> All orders</Link>
      <PageHeader title={order.order_number} description={`Placed ${formatDateTime(order.created_at)}`} actions={<><StatusBadge meta={ORDER_STATUS[order.status]} /><StatusBadge meta={PAYMENT_STATUS[order.payment_status]} showIcon={false} /></>} />

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card title="Items">
            <ul className="divide-y divide-ink-100 px-5">
              {order.items?.map((i) => (
                <li key={i.id} className="flex items-center gap-4 py-4">
                  <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-ink-100"><ProductImage src={i.product_image} alt={i.product_name} className="h-full w-full object-contain p-1 mix-blend-multiply" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{i.product_name || "Removed product"}</p>
                    {i.variant_name && <p className="text-sm text-ink-500">{i.variant_name}</p>}
                    <p className="text-sm text-ink-500">{i.quantity} × {formatPrice(i.price)} <span className="text-xs">(price at purchase)</span></p>
                  </div>
                  <p className="font-display font-bold tabular-nums">{formatPrice(i.subtotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-ink-100 p-5 text-sm">
              <div className="flex justify-between text-ink-500"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal)}</dd></div>
              {discount > 0 && <div className="flex justify-between text-leaf"><dt>Discount ({order.coupon_code})</dt><dd>− {formatPrice(discount)}</dd></div>}
              <div className="flex justify-between text-ink-500"><dt>Shipping · {order.delivery_method_name || "—"}</dt><dd>{formatPrice(order.shipping_charge)}</dd></div>
              <div className="flex items-baseline justify-between border-t border-ink-100 pt-3"><dt className="font-bold">Total</dt><dd className="font-display text-xl font-extrabold">{formatPrice(order.total_price)}</dd></div>
            </dl>
          </Card>

          <Card title="Status history">
            <ol className="space-y-4 p-5">
              {[...(order.history ?? [])].reverse().map((h) => (
                <li key={h.id} className="flex gap-3">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-ink" />
                  <div><p className="text-sm font-semibold">{h.status_display}</p><p className="text-xs text-ink-500">{formatDateTime(h.created_at)}{h.changed_by_name ? ` · ${h.changed_by_name}` : ""}{h.note ? ` · ${h.note}` : ""}</p></div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Update status">
            <div className="space-y-3 p-5">
              {forward.length === 0 && !canCancel ? (
                <p className="text-sm text-ink-500">This order is {order.status_display.toLowerCase()}; no further changes are possible.</p>
              ) : (
                <>
                  {forward.length > 0 && (
                    <>
                      <label className="block text-sm font-semibold" htmlFor="next-status">Move to</label>
                      <select id="next-status" value={next} onChange={(e) => setNext(e.target.value as OrderStatus)} className={`${inputClass} !py-2.5`}>
                        <option value="">Select next status</option>{forward.map((s) => <option key={s} value={s}>{ORDER_STATUS[s].label}</option>)}
                      </select>
                      <input aria-label="Note (optional)" className={inputClass} placeholder="Note (optional), e.g. courier tracking no." value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
                      <button type="button" disabled={!next || busy} onClick={() => next && update(next, note)} className={`${primaryButton} w-full`}>{busy && <LoaderCircle size={16} className="animate-spin" />}Update status</button>
                    </>
                  )}
                  {canCancel && (
                    <button type="button" onClick={() => setCancelling(true)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-rhodo text-sm font-semibold text-rhodo hover:bg-rhodo-100"><Ban size={16} /> Cancel order</button>
                  )}
                </>
              )}
              {order.status === "delivered" && <p className="text-xs text-ink-500">Cash on delivery was collected, so payment is marked paid.</p>}
              {order.cancel_reason && <p className="rounded-xl bg-rhodo-100 p-3 text-sm text-rhodo">Cancelled: {order.cancel_reason}</p>}
            </div>
          </Card>

          <Card title="Customer">
            <div className="space-y-1 p-5 text-sm">
              <p className="font-semibold">{order.contact_name || "—"}</p>
              {order.customer && <p><Link href={`/admin/customers/${order.customer.id}`} className="text-ink-500 underline-offset-4 hover:underline">@{order.customer.username}</Link></p>}
              <p className="text-ink-500">{order.contact_email}</p>
              <p className="text-ink-500">{order.contact_phone}</p>
            </div>
          </Card>
          <Card title="Shipping address">
            <address className="p-5 text-sm not-italic leading-relaxed text-ink-500">
              {order.shipping_address ? <>{order.shipping_address}<br />{order.shipping_city}, {order.shipping_state} {order.shipping_postal_code}<br />{order.shipping_country}</> : "No shipping details recorded (legacy order)."}
              {order.notes && <p className="mt-3 rounded-xl bg-ink-50 p-3 text-ink"><span className="font-semibold">Customer note:</span> {order.notes}</p>}
            </address>
          </Card>
          <Card title="Payment">
            <div className="space-y-2 p-5 text-sm"><p>{order.payment_method === "COD" ? "Cash on Delivery" : order.payment_method}</p><StatusBadge meta={PAYMENT_STATUS[order.payment_status]} showIcon={false} /></div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={cancelling} tone="danger" title="Cancel this order?"
        description={<div className="space-y-3"><p>Stock is returned to inventory and any coupon is released. The customer sees the order as cancelled. This cannot be undone.</p><input aria-label="Cancellation reason" className={inputClass} placeholder="Reason (shown in history)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></div>}
        confirmLabel="Cancel order" cancelLabel="Keep order" loading={busy}
        onConfirm={() => update("cancelled", reason.trim() || "Cancelled by store")} onCancel={() => setCancelling(false)}
      />
    </div>
  );
}
