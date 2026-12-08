"use client";

import Link from "next/link";
import { useState } from "react";
import { Package, Pencil, Plus, Trash2 } from "lucide-react";
import { useAdminList } from "../../../hooks/useAdminList";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../hooks/useToast";
import { api } from "../../../utils/api";
import { Card, IconButton, PageHeader, SearchInput, TableWrap, Toggle, selectClass, td, th, trClass } from "../../../components/admin/ui";
import ProductImage from "../../../components/ProductImage";
import StatusBadge from "../../../components/ui/StatusBadge";
import Pagination from "../../../components/ui/Pagination";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import { EmptyState, ErrorState } from "../../../components/ui/States";
import { TableSkeleton } from "../../../components/Skeletons";
import { accentButton } from "../../../components/ui/FormField";
import { formatPrice } from "../../../utils/format";
import { STOCK_STATUS } from "../../../utils/status";
import type { AdminBrand, AdminCategory, AdminProduct } from "../../../types";

export default function AdminProducts() {
  const toast = useToast();
  const list = useAdminList<AdminProduct>("/api/admin/products/", { category: "", brand: "", status: "", stock: "", ordering: "-id" });
  const categories = useApi<AdminCategory[]>("/api/admin/categories/", { all: 1 });
  const brands = useApi<AdminBrand[]>("/api/admin/brands/", { all: 1 });
  const [deleting, setDeleting] = useState<AdminProduct | null>(null);
  const [busy, setBusy] = useState(false);
  const { filters, setFilter } = list;

  const toggle = async (p: AdminProduct) => {
    try {
      const updated = await api.post<AdminProduct>(`/api/admin/products/${p.id}/toggle/`);
      toast.success(`${p.name} is now ${updated.is_active ? "active" : "inactive"}`);
      list.reload();
    } catch (e) { toast.error((e as Error).message); }
  };
  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.del(`/api/admin/products/${deleting.id}/`);
      toast.success("Product deleted");
      setDeleting(null);
      list.reload();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const rows = list.data?.results ?? [];
  return (
    <div>
      <PageHeader title="Products" description="Manage your catalogue, pricing and availability." actions={<Link href="/admin/products/new" className={`${accentButton} !h-10 !px-5`}><Plus size={16} /> Add product</Link>} />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
          <SearchInput value={filters.q} onChange={(v) => setFilter("q", v)} placeholder="Search products" className="w-full sm:w-64" />
          <select aria-label="Category" className={selectClass} value={filters.category} onChange={(e) => setFilter("category", e.target.value)}>
            <option value="">All categories</option>{categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select aria-label="Brand" className={selectClass} value={filters.brand} onChange={(e) => setFilter("brand", e.target.value)}>
            <option value="">All brands</option>{brands.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select aria-label="Status" className={selectClass} value={filters.status} onChange={(e) => setFilter("status", e.target.value)}>
            <option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option>
          </select>
          <select aria-label="Stock" className={selectClass} value={filters.stock} onChange={(e) => setFilter("stock", e.target.value)}>
            <option value="">Any stock</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option>
          </select>
          <select aria-label="Sort" className={selectClass} value={filters.ordering} onChange={(e) => setFilter("ordering", e.target.value)}>
            <option value="-id">Newest</option><option value="name">Name A–Z</option><option value="-price">Price high–low</option><option value="price">Price low–high</option>
          </select>
        </div>

        {list.loading ? <TableSkeleton cols={6} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
          <EmptyState icon={Package} title="No products found" description="Try different filters, or add your first product." />
        ) : (
          <>
            <TableWrap>
              <thead><tr><th className={th}>Product</th><th className={th}>Category</th><th className={th}>Price</th><th className={th}>Stock</th><th className={th}>Active</th><th className={`${th} text-right`}>Actions</th></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={trClass}>
                    <td className={td}>
                      <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                        <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-ink-100"><ProductImage src={p.image} alt={p.name} className="h-full w-full object-contain p-1 mix-blend-multiply" /></span>
                        <span><span className="block font-semibold hover:underline">{p.name}</span>{p.brand_name && <span className="text-xs text-ink-500">{p.brand_name}</span>}</span>
                      </Link>
                    </td>
                    <td className={`${td} text-ink-500`}>{p.category_name}</td>
                    <td className={`${td} font-semibold tabular-nums`}>{formatPrice(p.price)}</td>
                    <td className={td}><span className="flex items-center gap-2"><span className="tabular-nums">{p.available_stock}</span><StatusBadge meta={STOCK_STATUS[p.stock_status]} showIcon={false} /></span></td>
                    <td className={td}><Toggle checked={p.is_active} onChange={() => toggle(p)} label={`${p.name} active`} /></td>
                    <td className={`${td} text-right`}>
                      <IconButton label={`Edit ${p.name}`} href={`/admin/products/${p.id}`}><Pencil size={16} /></IconButton>
                      <IconButton label={`Delete ${p.name}`} tone="danger" onClick={() => setDeleting(p)}><Trash2 size={16} /></IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
          </>
        )}
      </Card>
      <ConfirmDialog open={!!deleting} tone="danger" title="Delete this product?" description={deleting ? `"${deleting.name}" will be removed from the shop and from customers' carts. Past orders keep their purchase details.` : undefined} confirmLabel="Delete product" loading={busy} onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  );
}
