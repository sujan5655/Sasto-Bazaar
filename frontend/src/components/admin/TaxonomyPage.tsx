"use client";

import { useRef, useState, type FormEvent } from "react";
import { ImagePlus, LoaderCircle, Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import { useAdminList } from "../../hooks/useAdminList";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../hooks/useToast";
import { api, ApiError } from "../../utils/api";
import { Card, IconButton, Modal, PageHeader, SearchInput, TableWrap, Toggle, selectClass, td, th, trClass } from "./ui";
import ProductImage from "../ProductImage";
import Pagination from "../ui/Pagination";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField, { accentButton, inputClass, inputErrorClass, outlineButton, primaryButton } from "../ui/FormField";
import { EmptyState, ErrorState } from "../ui/States";
import { TableSkeleton } from "../Skeletons";
import type { AdminBrand, AdminCategory } from "../../types";

type Item = (AdminCategory | AdminBrand) & { logo?: string | null; image?: string | null };

interface Props {
  kind: "category" | "brand";
  icon: LucideIcon;
}

export default function TaxonomyPage({ kind, icon: Icon }: Props) {
  const isCat = kind === "category";
  const base = isCat ? "/api/admin/categories/" : "/api/admin/brands/";
  const noun = isCat ? "category" : "brand";
  const imageField = isCat ? "image" : "logo";
  const toast = useToast();
  const list = useAdminList<Item>(base);
  const parents = useApi<AdminCategory[]>(isCat ? base : null, { all: 1 });

  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ name: "", slug: "", description: "", parent: "", is_active: true });
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const open = (item: Item | "new") => {
    setErrors({}); setFile(null);
    if (item === "new") setForm({ name: "", slug: "", description: "", parent: "", is_active: true });
    else setForm({ name: item.name, slug: item.slug, description: item.description ?? "", parent: String((item as AdminCategory).parent ?? ""), is_active: item.is_active ?? true });
    setEditing(item);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setErrors({ name: `Enter a ${noun} name.` });
    const fd = new FormData();
    fd.append("name", form.name.trim());
    if (form.slug.trim()) fd.append("slug", form.slug.trim());
    fd.append("description", form.description);
    fd.append("is_active", String(form.is_active));
    if (isCat) fd.append("parent", form.parent);
    if (file) fd.append(imageField, file);
    setBusy(true);
    try {
      if (editing && editing !== "new") await api.patch(`${base}${editing.id}/`, fd);
      else await api.post(base, fd);
      toast.success(`${noun[0].toUpperCase()}${noun.slice(1)} ${editing === "new" ? "created" : "updated"}`);
      setEditing(null);
      list.reload();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.field) setErrors({ [apiErr.field]: apiErr.message }); else toast.error(apiErr.message);
    } finally { setBusy(false); }
  };

  const toggleActive = async (item: Item) => {
    try { await api.patch(`${base}${item.id}/`, { is_active: !item.is_active }); list.reload(); } catch (e) { toast.error((e as Error).message); }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try { await api.del(`${base}${deleting.id}/`); toast.success(`${noun[0].toUpperCase()}${noun.slice(1)} deleted`); setDeleting(null); list.reload(); }
    catch (e) { toast.error((e as Error).message); setDeleting(null); } finally { setBusy(false); }
  };

  const rows = list.data?.results ?? [];
  const existingImage = editing && editing !== "new" ? (editing as Item)[imageField as "image"] : null;

  return (
    <div>
      <PageHeader
        title={isCat ? "Categories" : "Brands"}
        description={isCat ? "Organise your catalogue into categories." : "Manage the brands you sell."}
        actions={<button type="button" onClick={() => open("new")} className={`${accentButton} !h-10 !px-5`}><Plus size={16} /> New {noun}</button>}
      />
      <Card>
        <div className="border-b border-ink-100 p-4"><SearchInput value={list.filters.q} onChange={(v) => list.setFilter("q", v)} placeholder={`Search ${noun === "category" ? "categories" : "brands"}`} className="w-full sm:w-72" /></div>
        {list.loading ? <TableSkeleton cols={5} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
          <EmptyState icon={Icon} title={`No ${isCat ? "categories" : "brands"} found`} description={`Create your first ${noun}.`} />
        ) : (
          <>
            <TableWrap>
              <thead><tr><th className={th}>{isCat ? "Category" : "Brand"}</th>{isCat && <th className={th}>Parent</th>}<th className={th}>Products</th><th className={th}>Active</th><th className={`${th} text-right`}>Actions</th></tr></thead>
              <tbody>
                {rows.map((it) => (
                  <tr key={it.id} className={trClass}>
                    <td className={td}>
                      <span className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ink-100">
                          {(it as Item)[imageField as "image"] ? <ProductImage src={(it as Item)[imageField as "image"]} alt="" className="h-full w-full object-cover" /> : <Icon size={18} className="text-ink-300" />}
                        </span>
                        <span><span className="block font-semibold">{it.name}</span><span className="text-xs text-ink-500">/{it.slug}</span></span>
                      </span>
                    </td>
                    {isCat && <td className={`${td} text-ink-500`}>{(it as AdminCategory).parent_name ?? "—"}</td>}
                    <td className={`${td} tabular-nums`}>{it.product_count}</td>
                    <td className={td}><Toggle checked={!!it.is_active} onChange={() => toggleActive(it)} label={`${it.name} active`} /></td>
                    <td className={`${td} text-right`}>
                      <IconButton label={`Edit ${it.name}`} onClick={() => open(it)}><Pencil size={16} /></IconButton>
                      <IconButton label={`Delete ${it.name}`} tone="danger" onClick={() => setDeleting(it)}><Trash2 size={16} /></IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
          </>
        )}
      </Card>

      <Modal open={!!editing} title={editing === "new" ? `New ${noun}` : `Edit ${noun}`} onClose={() => !busy && setEditing(null)}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField id="tx-name" label="Name" required error={errors.name}>
            <input id="tx-name" className={`${inputClass} ${errors.name ? inputErrorClass : ""}`} value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setErrors({}); }} aria-describedby="tx-name-error" />
          </FormField>
          <FormField id="tx-slug" label="Slug" hint="Used in URLs. Leave empty to generate it from the name." error={errors.slug}>
            <input id="tx-slug" className={inputClass} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </FormField>
          <FormField id="tx-desc" label="Description"><textarea id="tx-desc" rows={3} className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
          {isCat && (
            <FormField id="tx-parent" label="Parent category" error={errors.parent}>
              <select id="tx-parent" className={`${selectClass} w-full !h-[46px]`} value={form.parent} onChange={(e) => setForm({ ...form, parent: e.target.value })}>
                <option value="">None (top level)</option>
                {parents.data?.filter((p) => editing === "new" || p.id !== (editing as Item)?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </FormField>
          )}
          <div>
            <span className="mb-1.5 block text-sm font-semibold">{isCat ? "Image" : "Logo"}</span>
            <div className="flex items-center gap-3">
              <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-ink-100">
                {file ?   <img src={URL.createObjectURL(file)} alt="" className="h-full w-full object-cover" /> : existingImage ? <ProductImage src={existingImage} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={20} className="text-ink-300" />}
              </span>
              <button type="button" onClick={() => fileRef.current?.click()} className={`${outlineButton} !h-10`}>{file ? "Change file" : "Choose file"}</button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f && f.size > 5 * 1024 * 1024) toast.error("Image is larger than 5 MB."); else setFile(f ?? null); }} />
            </div>
          </div>
          <label className="flex items-center gap-3 text-sm"><Toggle checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label="Active" /> Active (visible in the shop)</label>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setEditing(null)} disabled={busy} className={outlineButton}>Cancel</button>
            <button type="submit" disabled={busy} className={primaryButton}>{busy && <LoaderCircle size={16} className="animate-spin" />}Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting} tone="danger" title={`Delete this ${noun}?`}
        description={deleting ? (isCat ? `"${deleting.name}" will be removed. Categories that still contain products cannot be deleted.` : `"${deleting.name}" will be removed. Its products will stay but have no brand.`) : undefined}
        confirmLabel={`Delete ${noun}`} loading={busy} onConfirm={remove} onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
