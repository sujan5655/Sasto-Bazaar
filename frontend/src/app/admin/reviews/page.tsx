"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck, Check, MessageSquareText, Trash2, X } from "lucide-react";
import { useAdminList } from "../../../hooks/useAdminList";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../hooks/useToast";
import { api } from "../../../utils/api";
import { Card, FilterChips, PageHeader, SearchInput, selectClass } from "../../../components/admin/ui";
import { StarRating } from "../../../components/ui/StarRating";
import StatusBadge from "../../../components/ui/StatusBadge";
import Pagination from "../../../components/ui/Pagination";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import { EmptyState, ErrorState } from "../../../components/ui/States";
import { ListSkeleton } from "../../../components/Skeletons";
import { formatDateTime } from "../../../utils/format";
import { REVIEW_STATUS } from "../../../utils/status";
import type { AdminProduct, AdminReview, Paginated } from "../../../types";

export default function AdminReviews() {
  const toast = useToast();
  const list = useAdminList<AdminReview>("/api/admin/reviews/", { status: "", rating: "", product: "" });
  const products = useApi<Paginated<AdminProduct>>("/api/admin/products/", { page_size: 100, ordering: "name" });
  const [deleting, setDeleting] = useState<AdminReview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("status");
    if (s) list.setFilter("status", s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (r: AdminReview, action: "approve" | "reject") => {
    try { await api.post(`/api/admin/reviews/${r.id}/${action}/`); toast.success(`Review ${action === "approve" ? "approved" : "rejected"}`); list.reload(); }
    catch (e) { toast.error((e as Error).message); }
  };
  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try { await api.del(`/api/admin/reviews/${deleting.id}/`); toast.success("Review removed"); setDeleting(null); list.reload(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const rows = list.data?.results ?? [];
  return (
    <div>
      <PageHeader title="Reviews" description="Moderate what customers say about your products." />
      <div className="space-y-3">
        <FilterChips label="Review status" value={list.filters.status} onChange={(v) => list.setFilter("status", v)} options={[{ value: "", label: "All" }, { value: "pending", label: "Pending" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }]} />
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput value={list.filters.q} onChange={(v) => list.setFilter("q", v)} placeholder="Search reviews" className="w-full sm:w-64" />
          <select aria-label="Product" className={selectClass} value={list.filters.product} onChange={(e) => list.setFilter("product", e.target.value)}>
            <option value="">All products</option>{products.data?.results.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select aria-label="Rating" className={selectClass} value={list.filters.rating} onChange={(e) => list.setFilter("rating", e.target.value)}>
            <option value="">Any rating</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
          </select>
        </div>
      </div>

      <div className="mt-5">
        {list.loading ? <ListSkeleton rows={4} className="h-32" /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
          <Card><EmptyState icon={MessageSquareText} title="No reviews found" description="Nothing matches these filters." /></Card>
        ) : (
          <>
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.id}>
                  <Card className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2"><StarRating value={r.rating} size={16} />{r.is_verified_purchase && <span className="inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2 py-0.5 text-xs font-semibold text-leaf"><BadgeCheck size={13} /> Verified purchase</span>}<StatusBadge meta={REVIEW_STATUS[r.status]} showIcon={false} /></div>
                        {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                      </div>
                      <div className="flex gap-1.5">
                        {r.status !== "approved" && <button type="button" onClick={() => act(r, "approve")} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-leaf-100 px-3 text-sm font-semibold text-leaf hover:brightness-95"><Check size={15} /> Approve</button>}
                        {r.status !== "rejected" && <button type="button" onClick={() => act(r, "reject")} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-marigold-100 px-3 text-sm font-semibold text-amber-ink hover:brightness-95"><X size={15} /> Reject</button>}
                        <button type="button" onClick={() => setDeleting(r)} aria-label="Delete review" title="Delete review" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-rhodo hover:bg-rhodo-100"><Trash2 size={16} /></button>
                      </div>
                    </div>
                    {r.comment && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-700">{r.comment}</p>}
                    <p className="mt-3 text-xs text-ink-500">By @{r.username} on <Link href={`/admin/products/${r.product}`} className="font-semibold text-ink hover:underline">{r.product_name}</Link> · {formatDateTime(r.created_at)}</p>
                  </Card>
                </li>
              ))}
            </ul>
            <Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} />
          </>
        )}
      </div>
      <ConfirmDialog open={!!deleting} tone="danger" title="Remove this review?" description="It is permanently deleted and the product rating is recalculated." confirmLabel="Remove review" loading={busy} onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  );
}
