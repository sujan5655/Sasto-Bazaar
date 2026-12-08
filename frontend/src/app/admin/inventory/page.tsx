"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Boxes, History, LoaderCircle, PackagePlus, TriangleAlert, Warehouse, Wallet } from "lucide-react";
import { useAdminList } from "../../../hooks/useAdminList";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../hooks/useToast";
import { api, ApiError } from "../../../utils/api";
import { Card, FilterChips, Modal, PageHeader, SearchInput, StatCard, TableWrap, selectClass, td, th, trClass } from "../../../components/admin/ui";
import ProductImage from "../../../components/ProductImage";
import StatusBadge from "../../../components/ui/StatusBadge";
import Pagination from "../../../components/ui/Pagination";
import { EmptyState, ErrorState } from "../../../components/ui/States";
import { CardGridSkeleton, TableSkeleton } from "../../../components/Skeletons";
import FormField, { inputClass, outlineButton, primaryButton } from "../../../components/ui/FormField";
import { formatDateTime, formatNumber, formatPrice } from "../../../utils/format";
import { STOCK_STATUS } from "../../../utils/status";
import type { InventoryReport, InventoryRow, StockMovement } from "../../../types";

interface Target { product: InventoryRow; variant?: InventoryRow["variants"][number] }

function AdjustDialog({ target, onClose, onDone }: { target: Target | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<"restock" | "adjust" | "set">("restock");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setMode("restock"); setAmount(""); setNote(""); setError(""); }, [target]);
  if (!target) return null;
  const current = target.variant ? target.variant.stock : target.product.available_stock;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (amount === "" || !Number.isInteger(n)) return setError("Enter a whole number.");
    if (mode === "restock" && n <= 0) return setError("Enter how many units arrived.");
    if (mode === "set" && n < 0) return setError("Stock cannot be negative.");
    setBusy(true);
    try {
      const body: Record<string, unknown> = { note, variant_id: target.variant?.id };
      if (mode === "set") body.set_to = n; else { body.change = n; body.reason = mode === "restock" ? "restock" : "adjustment"; }
      await api.post(`/api/admin/inventory/${target.product.id}/adjust/`, body);
      toast.success("Stock updated");
      onDone(); onClose();
    } catch (err) { setError((err as ApiError).message); } finally { setBusy(false); }
  };

  return (
    <Modal open title={`Adjust stock · ${target.product.name}${target.variant ? ` (${target.variant.name})` : ""}`} onClose={() => !busy && onClose()}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-ink-500">Current stock: <span className="font-semibold text-ink">{current}</span></p>
        <FilterChips label="Adjustment type" value={mode} onChange={setMode} options={[{ value: "restock", label: "Restock (+)" }, { value: "adjust", label: "Adjust (+/−)" }, { value: "set", label: "Set exact" }]} />
        <FormField id="adj-n" label={mode === "restock" ? "Units received" : mode === "set" ? "New stock level" : "Change (use − to remove)"} error={error}>
          <input id="adj-n" type="number" autoFocus className={inputClass} value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} aria-describedby="adj-n-error" />
        </FormField>
        <FormField id="adj-note" label="Note (optional)"><input id="adj-note" className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Supplier delivery, stocktake correction" maxLength={200} /></FormField>
        <div className="flex justify-end gap-3">
          <button type="button" className={outlineButton} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={primaryButton} disabled={busy}>{busy && <LoaderCircle size={16} className="animate-spin" />}Save</button>
        </div>
      </form>
    </Modal>
  );
}

function StockTable() {
  const list = useAdminList<InventoryRow>("/api/admin/inventory/", { stock: "" });
  const report = useApi<InventoryReport>("/api/admin/inventory/report/");
  const [target, setTarget] = useState<Target | null>(null);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("stock");
    if (s) list.setFilter("stock", s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = list.data?.results ?? [];
  const refresh = () => { list.reload(); report.reload(); };
  const r = report.data;

  return (
    <div className="space-y-6">
      {report.loading ? <CardGridSkeleton count={4} /> : r && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Units on hand" value={formatNumber(r.total_units)} icon={Boxes} tone="bg-sky-100 text-sky" sub={`${r.total_products} products`} />
            <StatCard label="Stock value (at price)" value={formatPrice(r.stock_value)} icon={Wallet} tone="bg-leaf-100 text-leaf" />
            <StatCard label="Low / out of stock" value={`${r.low_stock} / ${r.out_of_stock}`} icon={TriangleAlert} tone="bg-rhodo-100 text-rhodo" sub={`${r.in_stock} healthy`} />
            <StatCard label="Units sold · 30 days" value={formatNumber(r.units_sold_30d)} icon={Warehouse} tone="bg-marigold-100 text-amber-ink" />
          </div>
          <Card title="Inventory by category">
            <TableWrap>
              <thead><tr><th className={th}>Category</th><th className={th}>Products</th><th className={th}>Units</th><th className={th}>Value</th></tr></thead>
              <tbody>{r.by_category.map((c) => <tr key={c.category} className={trClass}><td className={`${td} font-semibold`}>{c.category}</td><td className={`${td} tabular-nums`}>{c.products}</td><td className={`${td} tabular-nums`}>{c.units}</td><td className={`${td} tabular-nums`}>{formatPrice(c.value)}</td></tr>)}</tbody>
            </TableWrap>
          </Card>
        </>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
          <SearchInput value={list.filters.q} onChange={(v) => list.setFilter("q", v)} placeholder="Search name or SKU" className="w-full sm:w-64" />
          <FilterChips label="Stock level" value={list.filters.stock} onChange={(v) => list.setFilter("stock", v)} options={[{ value: "", label: "All" }, { value: "in", label: "In stock" }, { value: "low", label: "Low" }, { value: "out", label: "Out of stock" }]} />
        </div>
        {list.loading ? <TableSkeleton cols={5} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
          <EmptyState icon={Boxes} title="No products match" description="Try another filter." />
        ) : (
          <>
            <TableWrap>
              <thead><tr><th className={th}>Product</th><th className={th}>On hand</th><th className={th}>Alert at</th><th className={th}>Status</th><th className={th}>Value</th><th className={`${th} text-right`}>Adjust</th></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <>
                    <tr key={p.id} className={trClass}>
                      <td className={td}><Link href={`/admin/products/${p.id}`} className="flex items-center gap-3"><span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-ink-100"><ProductImage src={p.image} alt="" className="h-full w-full object-contain p-1 mix-blend-multiply" /></span><span><span className="block font-semibold hover:underline">{p.name}</span><span className="text-xs text-ink-500">{p.category_name}{!p.is_active && " · inactive"}</span></span></Link></td>
                      <td className={`${td} font-display text-lg font-bold tabular-nums`}>{p.available_stock}</td>
                      <td className={`${td} tabular-nums text-ink-500`}>{p.low_stock_threshold}</td>
                      <td className={td}><StatusBadge meta={STOCK_STATUS[p.stock_status]} /></td>
                      <td className={`${td} tabular-nums text-ink-500`}>{formatPrice(p.stock_value)}</td>
                      <td className={`${td} text-right`}>{p.variants.length === 0 && <button type="button" onClick={() => setTarget({ product: p })} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink-100 px-3 text-sm font-semibold hover:bg-ink-200"><PackagePlus size={15} /> Adjust</button>}</td>
                    </tr>
                    {p.variants.map((v) => (
                      <tr key={`v${v.id}`} className="bg-ink-50/50">
                        <td className={`${td} pl-20 text-sm text-ink-500`}>↳ {v.name}{v.sku && ` · ${v.sku}`}</td>
                        <td className={`${td} tabular-nums`}>{v.stock}</td><td className={td} /><td className={td}>{v.stock <= 0 && <StatusBadge meta={STOCK_STATUS.out_of_stock} showIcon={false} />}</td><td className={td} />
                        <td className={`${td} text-right`}><button type="button" onClick={() => setTarget({ product: p, variant: v })} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold ring-1 ring-ink-200 hover:ring-ink"><PackagePlus size={13} /> Adjust</button></td>
                      </tr>
                    ))}
                  </>
                ))}
              </tbody>
            </TableWrap>
            <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
          </>
        )}
      </Card>
      <AdjustDialog target={target} onClose={() => setTarget(null)} onDone={refresh} />
    </div>
  );
}

function Movements() {
  const list = useAdminList<StockMovement>("/api/admin/inventory/movements/", { reason: "" });
  const rows = list.data?.results ?? [];
  return (
    <Card>
      <div className="border-b border-ink-100 p-4">
        <select aria-label="Reason" className={selectClass} value={list.filters.reason} onChange={(e) => list.setFilter("reason", e.target.value)}>
          <option value="">All movements</option><option value="order">Orders</option><option value="cancel">Cancellations</option><option value="restock">Restocks</option><option value="adjustment">Adjustments</option><option value="initial">Initial stock</option>
        </select>
      </div>
      {list.loading ? <TableSkeleton cols={5} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? <EmptyState icon={History} title="No stock movements yet" /> : (
        <>
          <TableWrap>
            <thead><tr><th className={th}>When</th><th className={th}>Product</th><th className={th}>Change</th><th className={th}>Balance</th><th className={th}>Reason</th><th className={th}>By</th></tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className={trClass}>
                  <td className={`${td} whitespace-nowrap text-ink-500`}>{formatDateTime(m.created_at)}</td>
                  <td className={td}><span className="font-semibold">{m.product_name}</span>{m.variant_name && <span className="text-ink-500"> · {m.variant_name}</span>}</td>
                  <td className={`${td} font-semibold tabular-nums ${m.change > 0 ? "text-leaf" : "text-rhodo"}`}>{m.change > 0 ? `+${m.change}` : m.change}</td>
                  <td className={`${td} tabular-nums`}>{m.quantity_after}</td>
                  <td className={td}>{m.reason_display}{m.note && <span className="block text-xs text-ink-500">{m.note}</span>}</td>
                  <td className={`${td} text-ink-500`}>{m.created_by_name || "—"}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
        </>
      )}
    </Card>
  );
}

export default function AdminInventory() {
  const [tab, setTab] = useState<"stock" | "history">("stock");
  return (
    <div>
      <PageHeader title="Inventory" description="Stock levels, adjustments and reports." actions={<FilterChips label="Inventory view" value={tab} onChange={setTab} options={[{ value: "stock", label: "Stock levels" }, { value: "history", label: "Movement history" }]} />} />
      {tab === "stock" ? <StockTable /> : <Movements />}
    </div>
  );
}
