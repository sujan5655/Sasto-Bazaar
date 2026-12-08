"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Ban } from "lucide-react";
import { useApi } from "../../../../../hooks/useApi";
import { useToast } from "../../../../../hooks/useToast";
import { api } from "../../../../../utils/api";
import { ErrorState } from "../../../../../components/ui/States";
import { Skeleton } from "../../../../../components/Skeletons";
import ConfirmDialog from "../../../../../components/ui/ConfirmDialog";
import { inputClass } from "../../../../../components/ui/FormField";
import OrderSupportChat from "../../../../../components/assistant/OrderSupportChat";
import { OrderBadges, OrderItemsList, OrderTimeline, OrderTotals, ShippingInfo } from "../../../../../components/account/OrderParts";
import { formatDateTime } from "../../../../../utils/format";
import type { Order } from "../../../../../types";

export default function OrderDetailPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const toast = useToast();
  const { data: order, setData, loading, error, reload } = useApi<Order>(`/api/orders/${orderNumber}/`);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    setBusy(true);
    try {
      const updated = await api.post<Order>(`/api/orders/${orderNumber}/cancel/`, { reason: reason.trim() || "Cancelled by customer" });
      setData(updated);
      toast.success("Your order was cancelled");
      setConfirming(false);
    } catch (e) {
      toast.error((e as Error).message);
      setConfirming(false);
      reload();
    } finally {
      setBusy(false);
    }
  };

  // quiet refresh after the support agent acts, so the chat is not unmounted by the loading skeleton
  const refresh = async () => { try { setData(await api.get<Order>(`/api/orders/${orderNumber}/`)); } catch { /* keep the current view */ } };

  if (loading) return <div aria-busy="true" className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-64 rounded-3xl" /></div>;
  if (error || !order) return <ErrorState message={error ?? "Order not found."} onRetry={reload} />;

  const card = "rounded-3xl bg-white p-5 sm:p-7";
  return (
    <div>
      <Link href="/account/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink"><ArrowLeft size={15} /> All orders</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">{order.order_number}</h1>
          <p className="text-sm text-ink-500">Placed {formatDateTime(order.created_at)}</p>
        </div>
        <OrderBadges order={order} />
      </div>

      <section className={`${card} mt-6`} aria-labelledby="track-h">
        <h2 id="track-h" className="mb-5 text-lg font-bold">Order tracking</h2>
        <OrderTimeline status={order.status} history={order.history ?? []} />
        {order.can_cancel && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-5">
            <p className="text-sm text-ink-500">You can cancel this order until it starts processing.</p>
            <button type="button" onClick={() => setConfirming(true)} className="inline-flex h-11 items-center gap-2 rounded-full border border-rhodo px-5 text-sm font-semibold text-rhodo transition hover:bg-rhodo-100">
              <Ban size={16} /> Cancel order
            </button>
          </div>
        )}
        {order.history && order.history.length > 0 && (
          <details className="mt-5 text-sm">
            <summary className="cursor-pointer font-semibold">Status history</summary>
            <ul className="mt-3 space-y-2 border-l-2 border-ink-100 pl-4">
              {[...order.history].reverse().map((h) => (
                <li key={h.id}>
                  <span className="font-semibold">{h.status_display}</span>
                  <span className="text-ink-500"> · {formatDateTime(h.created_at)}{h.note ? ` · ${h.note}` : ""}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <section className={card} aria-labelledby="items-h">
          <h2 id="items-h" className="text-lg font-bold">Items</h2>
          <OrderItemsList order={order} />
          {order.notes && <p className="mt-2 rounded-2xl bg-ink-50 p-3 text-sm"><span className="font-semibold">Your note:</span> {order.notes}</p>}
        </section>
        <div className="space-y-6">
          <section className={card}><h2 className="mb-3 text-lg font-bold">Summary</h2><OrderTotals order={order} /></section>
          <section className={card}><h2 className="mb-3 text-lg font-bold">Shipping</h2><ShippingInfo order={order} /></section>
          <section className={card}>
            <h2 className="mb-3 text-lg font-bold">Payment</h2>
            <p className="text-sm text-ink-500">{order.payment_method === "COD" ? "Cash on Delivery" : order.payment_method}</p>
            <div className="mt-2"><OrderBadges order={{ status: order.status, payment_status: order.payment_status }} /></div>
          </section>
        </div>
      </div>

      <div className="mt-6"><OrderSupportChat orderNumber={order.order_number} onOrderChanged={refresh} /></div>

      <ConfirmDialog
        open={confirming}
        tone="danger"
        title="Cancel this order?"
        description={
          <div className="space-y-3">
            <p>The items go back into stock and any coupon you used is released. This cannot be undone.</p>
            <label className="block text-ink">
              <span className="mb-1 block text-xs font-semibold">Reason (optional)</span>
              <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Ordered by mistake" />
            </label>
          </div>
        }
        confirmLabel="Yes, cancel order"
        cancelLabel="Keep order"
        loading={busy}
        onConfirm={cancel}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
