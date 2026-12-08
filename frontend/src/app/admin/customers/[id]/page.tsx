"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ShieldOff, UserCheck } from "lucide-react";
import { useApi } from "../../../../hooks/useApi";
import { useToast } from "../../../../hooks/useToast";
import { api } from "../../../../utils/api";
import { ActiveBadge, Card, PageHeader, StatCard, TableWrap, td, th, trClass } from "../../../../components/admin/ui";
import StatusBadge from "../../../../components/ui/StatusBadge";
import ConfirmDialog from "../../../../components/ui/ConfirmDialog";
import { ErrorState } from "../../../../components/ui/States";
import { Skeleton } from "../../../../components/Skeletons";
import { outlineButton } from "../../../../components/ui/FormField";
import { formatDate, formatDateTime, formatPrice } from "../../../../utils/format";
import { ORDER_STATUS } from "../../../../utils/status";
import { MessageSquareText, ShoppingBag, Wallet } from "lucide-react";
import type { AdminCustomerDetail } from "../../../../types";

export default function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data: c, setData, loading, error, reload } = useApi<AdminCustomerDetail>(`/api/admin/customers/${id}/`);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    try {
      const updated = await api.post<{ is_active: boolean }>(`/api/admin/customers/${id}/toggle/`);
      setData((cur) => (cur ? { ...cur, is_active: updated.is_active } : cur) as AdminCustomerDetail);
      toast.success(updated.is_active ? "Account reactivated" : "Account deactivated — they can no longer sign in");
      setConfirming(false);
    } catch (e) { toast.error((e as Error).message); setConfirming(false); } finally { setBusy(false); }
  };

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64 rounded-2xl" /></div>;
  if (error || !c) return <ErrorState message={error ?? "Customer not found."} onRetry={reload} />;

  return (
    <div>
      <Link href="/admin/customers" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink"><ArrowLeft size={15} /> All customers</Link>
      <PageHeader
        title={`${c.first_name} ${c.last_name}`.trim() || c.username}
        description={`@${c.username} · joined ${formatDate(c.date_joined)}`}
        actions={<><ActiveBadge active={c.is_active} />
          <button type="button" onClick={() => setConfirming(true)} className={`${outlineButton} !h-10`}>{c.is_active ? <><ShieldOff size={16} /> Deactivate</> : <><UserCheck size={16} /> Reactivate</>}</button></>}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Orders" value={c.order_count} icon={ShoppingBag} tone="bg-sky-100 text-sky" />
        <StatCard label="Total spent" value={formatPrice(c.total_spent)} icon={Wallet} tone="bg-leaf-100 text-leaf" />
        <StatCard label="Reviews" value={c.review_count} icon={MessageSquareText} tone="bg-marigold-100 text-amber-ink" />
      </div>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[22rem_1fr]">
        <div className="space-y-6">
          <Card title="Profile">
            <dl className="space-y-3 p-5 text-sm">
              <div><dt className="text-ink-500">Email</dt><dd className="font-semibold">{c.email || "—"}</dd></div>
              <div><dt className="text-ink-500">Phone</dt><dd className="font-semibold">{c.phone || "—"}</dd></div>
              <div><dt className="text-ink-500">Last login</dt><dd className="font-semibold">{formatDateTime(c.last_login)}</dd></div>
            </dl>
          </Card>
          <Card title="Addresses">
            {c.addresses.length === 0 ? <p className="p-5 text-sm text-ink-500">No saved addresses.</p> : (
              <ul className="divide-y divide-ink-100">
                {c.addresses.map((a) => (
                  <li key={a.id} className="p-5 text-sm text-ink-500">
                    <p className="font-semibold text-ink">{a.label || a.full_name}{a.is_default && <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[10px] text-white">Default</span>}</p>
                    {a.address_line}, {a.city}, {a.state} {a.postal_code}, {a.country}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card title="Order history">
          {c.orders.length === 0 ? <p className="p-5 text-sm text-ink-500">This customer has not placed an order yet.</p> : (
            <TableWrap>
              <thead><tr><th className={th}>Order</th><th className={th}>Placed</th><th className={th}>Total</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {c.orders.map((o) => (
                  <tr key={o.id} className={trClass}>
                    <td className={td}><Link href={`/admin/orders/${o.order_number}`} className="font-semibold hover:underline">{o.order_number}</Link></td>
                    <td className={`${td} text-ink-500`}>{formatDate(o.created_at)}</td>
                    <td className={`${td} font-semibold tabular-nums`}>{formatPrice(o.total_price)}</td>
                    <td className={td}><StatusBadge meta={ORDER_STATUS[o.status]} /></td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirming} tone={c.is_active ? "danger" : "default"} loading={busy}
        title={c.is_active ? "Deactivate this account?" : "Reactivate this account?"}
        description={c.is_active ? "They will be signed out and unable to log in until you reactivate the account. Their order history is kept." : "They will be able to log in again."}
        confirmLabel={c.is_active ? "Deactivate" : "Reactivate"} cancelLabel="Cancel" onConfirm={toggle} onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
