"use client";

import { useState, type FormEvent } from "react";
import { BadgePercent, LoaderCircle, Pencil, Plus, Receipt, Ticket, Trash2, Wallet } from "lucide-react";
import { useAdminList } from "../../../hooks/useAdminList";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../hooks/useToast";
import { api, ApiError } from "../../../utils/api";
import { Card, FilterChips, IconButton, Modal, PageHeader, SearchInput, StatCard, TableWrap, Toggle, selectClass, td, th, trClass } from "../../../components/admin/ui";
import StatusBadge from "../../../components/ui/StatusBadge";
import Pagination from "../../../components/ui/Pagination";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import { EmptyState, ErrorState } from "../../../components/ui/States";
import { TableSkeleton } from "../../../components/Skeletons";
import FormField, { accentButton, inputClass, inputErrorClass, outlineButton, primaryButton } from "../../../components/ui/FormField";
import { formatDate, formatDateTime, formatPrice, toDateTimeLocal } from "../../../utils/format";
import { COUPON_STATUS } from "../../../utils/status";
import type { AdminCoupon, CouponPerformance, CouponUsageRow } from "../../../types";

const EMPTY = { code: "", description: "", discount_type: "percentage", value: "", min_purchase: "0", max_discount: "", start_date: "", end_date: "", usage_limit: "", per_user_limit: "1", is_active: true };

function CouponForm({ coupon, onClose, onSaved }: { coupon: AdminCoupon | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState(coupon ? {
    code: coupon.code, description: coupon.description, discount_type: coupon.discount_type, value: String(coupon.value),
    min_purchase: String(coupon.min_purchase), max_discount: coupon.max_discount === null ? "" : String(coupon.max_discount),
    start_date: toDateTimeLocal(coupon.start_date), end_date: toDateTimeLocal(coupon.end_date),
    usage_limit: coupon.usage_limit === null ? "" : String(coupon.usage_limit), per_user_limit: coupon.per_user_limit === null ? "" : String(coupon.per_user_limit), is_active: coupon.is_active,
  } : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY, v: string | boolean) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };
  const cls = (k: string) => `${inputClass} ${errors[k] ? inputErrorClass : ""}`;
  const pct = f.discount_type === "percentage";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (!f.code.trim()) found.code = "Enter a coupon code.";
    if (!(Number(f.value) > 0)) found.value = "Enter a discount greater than zero.";
    else if (pct && Number(f.value) > 100) found.value = "A percentage cannot exceed 100.";
    if (f.start_date && f.end_date && f.end_date <= f.start_date) found.end_date = "The end date must be after the start date.";
    setErrors(found);
    if (Object.keys(found).length) return;
    const body = {
      code: f.code.trim().toUpperCase(), description: f.description, discount_type: f.discount_type, value: f.value,
      min_purchase: f.min_purchase || "0", max_discount: pct && f.max_discount ? f.max_discount : null,
      start_date: f.start_date ? new Date(f.start_date).toISOString() : null, end_date: f.end_date ? new Date(f.end_date).toISOString() : null,
      usage_limit: f.usage_limit ? Number(f.usage_limit) : null, per_user_limit: f.per_user_limit ? Number(f.per_user_limit) : null, is_active: f.is_active,
    };
    setBusy(true);
    try {
      if (coupon) await api.patch(`/api/admin/coupons/${coupon.id}/`, body); else await api.post("/api/admin/coupons/", body);
      toast.success(coupon ? "Coupon updated" : "Coupon created");
      onSaved(); onClose();
    } catch (err) {
      const apiErr = err as ApiError;
      const details = apiErr.data as Record<string, string[]> | null;
      const next: Record<string, string> = {};
      if (details && typeof details === "object") for (const [k, v] of Object.entries(details.details ?? details)) if (Array.isArray(v)) next[k] = String(v[0]);
      if (Object.keys(next).length) setErrors(next); else toast.error(apiErr.message);
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <FormField id="cp-code" label="Code" required error={errors.code}><input id="cp-code" className={`${cls("code")} uppercase`} value={f.code} onChange={(e) => set("code", e.target.value)} placeholder="WELCOME10" aria-describedby="cp-code-error" /></FormField>
      <FormField id="cp-type" label="Discount type"><select id="cp-type" className={`${selectClass} w-full !h-[46px]`} value={f.discount_type} onChange={(e) => set("discount_type", e.target.value)}><option value="percentage">Percentage (%)</option><option value="fixed">Fixed amount (Rs.)</option></select></FormField>
      <FormField id="cp-desc" label="Description" className="sm:col-span-2"><input id="cp-desc" className={inputClass} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Shown to staff only" /></FormField>
      <FormField id="cp-val" label={pct ? "Discount (%)" : "Discount (Rs.)"} required error={errors.value}><input id="cp-val" type="number" min="0" step="0.01" className={cls("value")} value={f.value} onChange={(e) => set("value", e.target.value)} aria-describedby="cp-val-error" /></FormField>
      <FormField id="cp-max" label="Maximum discount (Rs.)" hint={pct ? "Caps percentage discounts. Optional." : "Only used for percentage coupons."}><input id="cp-max" type="number" min="0" step="0.01" disabled={!pct} className={inputClass} value={f.max_discount} onChange={(e) => set("max_discount", e.target.value)} /></FormField>
      <FormField id="cp-min" label="Minimum purchase (Rs.)" error={errors.min_purchase}><input id="cp-min" type="number" min="0" step="0.01" className={cls("min_purchase")} value={f.min_purchase} onChange={(e) => set("min_purchase", e.target.value)} /></FormField>
      <div />
      <FormField id="cp-start" label="Starts"><input id="cp-start" type="datetime-local" className={inputClass} value={f.start_date} onChange={(e) => set("start_date", e.target.value)} /></FormField>
      <FormField id="cp-end" label="Expires" error={errors.end_date}><input id="cp-end" type="datetime-local" className={cls("end_date")} value={f.end_date} onChange={(e) => set("end_date", e.target.value)} aria-describedby="cp-end-error" /></FormField>
      <FormField id="cp-limit" label="Total usage limit" hint="Empty = unlimited"><input id="cp-limit" type="number" min="1" className={inputClass} value={f.usage_limit} onChange={(e) => set("usage_limit", e.target.value)} /></FormField>
      <FormField id="cp-user" label="Uses per customer" hint="Empty = unlimited"><input id="cp-user" type="number" min="1" className={inputClass} value={f.per_user_limit} onChange={(e) => set("per_user_limit", e.target.value)} /></FormField>
      <label className="flex items-center gap-3 text-sm sm:col-span-2"><Toggle checked={f.is_active} onChange={(v) => set("is_active", v)} label="Coupon active" /> Active</label>
      <div className="flex justify-end gap-3 sm:col-span-2">
        <button type="button" onClick={onClose} disabled={busy} className={outlineButton}>Cancel</button>
        <button type="submit" disabled={busy} className={primaryButton}>{busy && <LoaderCircle size={16} className="animate-spin" />}{coupon ? "Save changes" : "Create coupon"}</button>
      </div>
    </form>
  );
}

function Usages({ coupon, onClose }: { coupon: AdminCoupon; onClose: () => void }) {
  const { data, loading, error, reload } = useApi<{ results: CouponUsageRow[] }>("/api/admin/coupons/usages/", { coupon: coupon.id, page_size: 50 });
  return (
    <Modal open title={`Usage · ${coupon.code}`} onClose={onClose} wide>
      {loading ? <TableSkeleton rows={3} cols={4} /> : error ? <ErrorState message={error} onRetry={reload} /> : !data?.results.length ? <EmptyState icon={Receipt} title="Not used yet" /> : (
        <TableWrap>
          <thead><tr><th className={th}>Customer</th><th className={th}>Order</th><th className={th}>Discount</th><th className={th}>When</th></tr></thead>
          <tbody>{data.results.map((u) => <tr key={u.id} className={trClass}><td className={td}>@{u.username}</td><td className={td}>{u.order_number}{u.released && <span className="ml-2 text-xs text-ink-500">(order cancelled)</span>}</td><td className={`${td} tabular-nums`}>{formatPrice(u.discount_amount)}</td><td className={`${td} text-ink-500`}>{formatDateTime(u.created_at)}</td></tr>)}</tbody>
        </TableWrap>
      )}
    </Modal>
  );
}

export default function AdminCoupons() {
  const toast = useToast();
  const list = useAdminList<AdminCoupon>("/api/admin/coupons/", { status: "" });
  const perf = useApi<CouponPerformance>("/api/admin/coupons/performance/");
  const [editing, setEditing] = useState<AdminCoupon | "new" | null>(null);
  const [usage, setUsage] = useState<AdminCoupon | null>(null);
  const [deleting, setDeleting] = useState<AdminCoupon | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => { list.reload(); perf.reload(); };

  const toggle = async (c: AdminCoupon) => { try { await api.post(`/api/admin/coupons/${c.id}/toggle/`); refresh(); } catch (e) { toast.error((e as Error).message); } };
  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try { await api.del(`/api/admin/coupons/${deleting.id}/`); toast.success("Coupon deleted"); setDeleting(null); refresh(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const rows = list.data?.results ?? [];
  const p = perf.data;

  return (
    <div className="space-y-6">
      <PageHeader title="Coupons" description="Create discounts and track how they perform." actions={<button type="button" onClick={() => setEditing("new")} className={`${accentButton} !h-10 !px-5`}><Plus size={16} /> New coupon</button>} />
      {p && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Active coupons" value={`${p.active_coupons} / ${p.total_coupons}`} icon={Ticket} tone="bg-leaf-100 text-leaf" />
            <StatCard label="Redemptions" value={p.redemptions} icon={Receipt} tone="bg-sky-100 text-sky" />
            <StatCard label="Discount given" value={formatPrice(p.total_discount)} icon={BadgePercent} tone="bg-rhodo-100 text-rhodo" />
            <StatCard label="Revenue from coupon orders" value={formatPrice(p.order_value)} icon={Wallet} tone="bg-marigold-100 text-amber-ink" />
          </div>
          {p.top.length > 0 && (
            <Card title="Top coupons by discount given">
              <ul className="divide-y divide-ink-100">{p.top.map((t) => <li key={t.id} className="flex items-center justify-between px-5 py-3 text-sm"><span className="font-semibold">{t.code}</span><span className="text-ink-500">{t.redemptions} {t.redemptions === 1 ? "use" : "uses"} · {formatPrice(t.discount_given)}</span></li>)}</ul>
            </Card>
          )}
        </>
      )}
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
          <SearchInput value={list.filters.q} onChange={(v) => list.setFilter("q", v)} placeholder="Search code" className="w-full sm:w-60" />
          <FilterChips label="Coupon status" value={list.filters.status} onChange={(v) => list.setFilter("status", v)} options={[{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }, { value: "expired", label: "Expired" }]} />
        </div>
        {list.loading ? <TableSkeleton cols={7} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? <EmptyState icon={Ticket} title="No coupons yet" description="Create a coupon to offer a discount at checkout." /> : (
          <>
            <TableWrap>
              <thead><tr><th className={th}>Code</th><th className={th}>Discount</th><th className={th}>Min. purchase</th><th className={th}>Used</th><th className={th}>Given</th><th className={th}>Valid</th><th className={th}>Status</th><th className={th}>On</th><th className={`${th} text-right`}>Actions</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className={trClass}>
                    <td className={td}><button type="button" onClick={() => setUsage(c)} className="font-semibold underline-offset-4 hover:underline">{c.code}</button>{c.description && <span className="block text-xs text-ink-500">{c.description}</span>}</td>
                    <td className={`${td} tabular-nums`}>{c.discount_type === "percentage" ? `${Number(c.value)}%${c.max_discount ? ` (max ${formatPrice(c.max_discount)})` : ""}` : formatPrice(c.value)}</td>
                    <td className={`${td} tabular-nums text-ink-500`}>{Number(c.min_purchase) ? formatPrice(c.min_purchase) : "—"}</td>
                    <td className={`${td} tabular-nums`}>{c.times_used}{c.usage_limit ? ` / ${c.usage_limit}` : ""}</td>
                    <td className={`${td} tabular-nums`}>{formatPrice(c.total_discount)}</td>
                    <td className={`${td} whitespace-nowrap text-xs text-ink-500`}>{c.start_date ? formatDate(c.start_date) : "Now"} → {c.end_date ? formatDate(c.end_date) : "No end"}</td>
                    <td className={td}><StatusBadge meta={COUPON_STATUS[c.status]} showIcon={false} /></td>
                    <td className={td}><Toggle checked={c.is_active} onChange={() => toggle(c)} label={`${c.code} active`} /></td>
                    <td className={`${td} text-right`}>
                      <IconButton label={`Edit ${c.code}`} onClick={() => setEditing(c)}><Pencil size={16} /></IconButton>
                      <IconButton label={`Delete ${c.code}`} tone="danger" onClick={() => setDeleting(c)}><Trash2 size={16} /></IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
          </>
        )}
      </Card>
      <Modal open={!!editing} title={editing === "new" ? "New coupon" : "Edit coupon"} onClose={() => setEditing(null)} wide>
        {editing && <CouponForm coupon={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      </Modal>
      {usage && <Usages coupon={usage} onClose={() => setUsage(null)} />}
      <ConfirmDialog open={!!deleting} tone="danger" title="Delete this coupon?" description={deleting ? `${deleting.code} and its usage records will be permanently removed. Past orders keep their discount.` : undefined} confirmLabel="Delete coupon" loading={busy} onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  );
}
