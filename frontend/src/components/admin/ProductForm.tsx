"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ImagePlus, LoaderCircle, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../hooks/useToast";
import { api, ApiError } from "../../utils/api";
import { Card, Toggle, selectClass } from "./ui";
import FormField, { inputClass, inputErrorClass, outlineButton, primaryButton } from "../ui/FormField";
import ConfirmDialog from "../ui/ConfirmDialog";
import ProductImage from "../ProductImage";
import type { AdminBrand, AdminCategory, AdminProduct } from "../../types";

type Variant = AdminProduct["variants"][number];
const MAX_BYTES = 5 * 1024 * 1024;

function VariantsManager({ product, onChange }: { product: AdminProduct; onChange: (p: AdminProduct) => void }) {
  const toast = useToast();
  const empty = { name: "", sku: "", price: "", stock: "0", is_active: true };
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<Variant | null>(null);
  const [deleting, setDeleting] = useState<Variant | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => onChange(await api.get<AdminProduct>(`/api/admin/products/${product.id}/`));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Give the option a name, e.g. Large / Red.");
    setBusy(true);
    const body = { name: form.name.trim(), sku: form.sku.trim(), price: form.price === "" ? null : form.price, stock: Number(form.stock) || 0, is_active: form.is_active };
    try {
      if (editing) await api.patch(`/api/admin/products/${product.id}/variants/${editing.id}/`, body);
      else await api.post(`/api/admin/products/${product.id}/variants/`, body);
      toast.success(editing ? "Option updated" : "Option added");
      setForm(empty); setEditing(null); await refresh();
    } catch (err) { toast.error((err as ApiError).message); } finally { setBusy(false); }
  };

  const del = async () => {
    if (!deleting) return;
    setBusy(true);
    try { await api.del(`/api/admin/products/${product.id}/variants/${deleting.id}/`); toast.success("Option deleted"); setDeleting(null); await refresh(); }
    catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <Card title="Variations">
      <div className="space-y-4 p-5">
        <p className="text-sm text-ink-500">Options such as size or colour. When a product has active options, its stock is the sum of the options and shoppers must choose one.</p>
        {product.variants.length > 0 && (
          <ul className="divide-y divide-ink-100 rounded-xl border border-ink-100">
            {product.variants.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1"><span className="font-semibold">{v.name}</span>{v.sku && <span className="ml-2 text-xs text-ink-500">SKU {v.sku}</span>}</span>
                <span className="tabular-nums text-ink-500">{v.price !== null ? `Rs. ${Number(v.price).toLocaleString("en-IN")}` : "Product price"}</span>
                <span className="w-20 tabular-nums">{v.stock} in stock</span>
                {!v.is_active && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold text-ink-500">Inactive</span>}
                <button type="button" aria-label={`Edit ${v.name}`} onClick={() => { setEditing(v); setForm({ name: v.name, sku: v.sku, price: v.price === null ? "" : String(v.price), stock: String(v.stock), is_active: v.is_active }); }} className="rounded-lg p-2 hover:bg-ink-100"><Pencil size={15} /></button>
                <button type="button" aria-label={`Delete ${v.name}`} onClick={() => setDeleting(v)} className="rounded-lg p-2 text-rhodo hover:bg-rhodo-100"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={submit} className="grid gap-3 rounded-xl bg-ink-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <input aria-label="Option name" className={inputClass} placeholder="Name (Large / Red)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input aria-label="SKU" className={inputClass} placeholder="SKU (optional)" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          <input aria-label="Price override" type="number" min="0" step="0.01" className={inputClass} placeholder="Price (optional)" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          <input aria-label="Stock" type="number" min="0" className={inputClass} placeholder="Stock" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm"><Toggle checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label="Option active" /> Active</label>
            <button type="submit" disabled={busy} className={`${primaryButton} !h-11 flex-1 !px-4`}>{busy ? <LoaderCircle size={15} className="animate-spin" /> : editing ? "Save" : <><Plus size={15} /> Add</>}</button>
            {editing && <button type="button" onClick={() => { setEditing(null); setForm(empty); }} aria-label="Cancel editing" className="rounded-lg p-2 hover:bg-white"><X size={16} /></button>}
          </div>
        </form>
      </div>
      <ConfirmDialog open={!!deleting} tone="danger" title="Delete this option?" description={`"${deleting?.name}" will be removed. Carts holding it are cleared of that item.`} confirmLabel="Delete option" loading={busy} onConfirm={del} onCancel={() => setDeleting(null)} />
    </Card>
  );
}

function Gallery({ product, onChange }: { product: AdminProduct; onChange: (p: AdminProduct) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      if (!f.type.startsWith("image/")) return toast.error(`${f.name} is not an image.`);
      if (f.size > MAX_BYTES) return toast.error(`${f.name} is larger than 5 MB.`);
    }
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("images", f));
    setBusy(true);
    try { onChange(await api.post<AdminProduct>(`/api/admin/products/${product.id}/images/`, fd)); toast.success("Images uploaded"); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const cover = async (id: number) => {
    try { onChange(await api.post<AdminProduct>(`/api/admin/products/${product.id}/images/${id}/cover/`)); toast.success("Cover image updated"); } catch (e) { toast.error((e as Error).message); }
  };
  const remove = async () => {
    if (deleting === null) return;
    setBusy(true);
    try { onChange(await api.del<AdminProduct>(`/api/admin/products/${product.id}/images/${deleting}/`)); toast.success("Image removed"); setDeleting(null); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Card title="Images">
      <div className="p-5">
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {product.images.map((img) => {
            const isCover = !!product.image && product.image.endsWith(img.image.split("/media/").pop() ?? "\0");
            return (
              <li key={img.id} className={`group relative aspect-square overflow-hidden rounded-xl bg-ink-100 ${isCover ? "ring-2 ring-marigold" : ""}`}>
                <ProductImage src={img.image} alt={img.alt_text || product.name} className="h-full w-full object-contain p-2 mix-blend-multiply" />
                {isCover && <span className="absolute left-1.5 top-1.5 rounded-full bg-marigold px-2 py-0.5 text-[10px] font-bold">Cover</span>}
                <span className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-gradient-to-t from-ink/70 p-1.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                  {!isCover && <button type="button" onClick={() => cover(img.id)} aria-label="Set as cover" className="rounded-lg bg-white p-1.5"><Star size={14} /></button>}
                  <button type="button" onClick={() => setDeleting(img.id)} aria-label="Delete image" className="rounded-lg bg-white p-1.5 text-rhodo"><Trash2 size={14} /></button>
                </span>
              </li>
            );
          })}
          <li>
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink-200 text-xs font-semibold text-ink-500 transition hover:border-ink hover:text-ink disabled:opacity-50">
              {busy ? <LoaderCircle size={20} className="animate-spin" /> : <ImagePlus size={22} />} Add images
            </button>
          </li>
        </ul>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
        <p className="mt-3 text-xs text-ink-500">Up to 5 MB each. The first image becomes the cover shown in listings.</p>
      </div>
      <ConfirmDialog open={deleting !== null} tone="danger" title="Delete this image?" confirmLabel="Delete image" loading={busy} onConfirm={remove} onCancel={() => setDeleting(null)} />
    </Card>
  );
}

export default function ProductForm({ initial }: { initial?: AdminProduct }) {
  const router = useRouter();
  const toast = useToast();
  const categories = useApi<AdminCategory[]>("/api/admin/categories/", { all: 1 });
  const brands = useApi<AdminBrand[]>("/api/admin/brands/", { all: 1 });
  const [product, setProduct] = useState<AdminProduct | undefined>(initial);
  const [form, setForm] = useState({
    name: initial?.name ?? "", description: initial?.description ?? "", features: initial?.features ?? "", price: initial ? String(initial.price) : "",
    category: initial ? String(initial.category) : "", brand: initial?.brand ? String(initial.brand) : "",
    stock: initial ? String(initial.stock) : "0", low_stock_threshold: initial ? String(initial.low_stock_threshold) : "5",
    is_active: initial?.is_active ?? true,
  });
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const hasVariants = (product?.variants.filter((v) => v.is_active).length ?? 0) > 0;

  const set = (k: keyof typeof form, v: string | boolean) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };
  const cls = (k: string) => `${inputClass} ${errors[k] ? inputErrorClass : ""}`;

  const pick = (list: FileList | null) => {
    const ok: File[] = [];
    for (const f of Array.from(list ?? [])) {
      if (!f.type.startsWith("image/")) toast.error(`${f.name} is not an image.`);
      else if (f.size > MAX_BYTES) toast.error(`${f.name} is larger than 5 MB.`);
      else ok.push(f);
    }
    setFiles((cur) => [...cur, ...ok]);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (!form.name.trim()) found.name = "Enter a product name.";
    if (!(Number(form.price) > 0)) found.price = "Enter a price greater than zero.";
    if (!form.category) found.category = "Choose a category.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const body = {
      name: form.name.trim(), description: form.description, features: form.features, price: form.price, category: Number(form.category),
      brand: form.brand ? Number(form.brand) : null, stock: Number(form.stock) || 0,
      low_stock_threshold: Number(form.low_stock_threshold) || 0, is_active: form.is_active,
    };
    try {
      if (product) {
        const updated = await api.patch<AdminProduct>(`/api/admin/products/${product.id}/`, hasVariants ? { ...body, stock: undefined } : body);
        setProduct(updated);
        toast.success("Product saved");
      } else {
        const created = await api.post<AdminProduct>("/api/admin/products/", body);
        if (files.length) {
          const fd = new FormData();
          files.forEach((f) => fd.append("images", f));
          try { await api.post(`/api/admin/products/${created.id}/images/`, fd); } catch (err) { toast.error(`Product created, but images failed: ${(err as Error).message}`); }
        }
        toast.success("Product created");
        router.replace(`/admin/products/${created.id}`);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.field) setErrors({ [apiErr.field]: apiErr.message }); else toast.error(apiErr.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submit} noValidate className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <Card title="Details">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <FormField id="pf-name" label="Name" required error={errors.name} className="sm:col-span-2">
              <input id="pf-name" className={cls("name")} value={form.name} onChange={(e) => set("name", e.target.value)} aria-describedby="pf-name-error" />
            </FormField>
            <FormField id="pf-desc" label="Description" className="sm:col-span-2">
              <textarea id="pf-desc" rows={5} className={inputClass} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </FormField>
            <FormField id="pf-features" label="Key features" hint="One per line. Shown on the product page and used by the AI shopping assistant." className="sm:col-span-2">
              <textarea id="pf-features" rows={4} className={inputClass} placeholder={"Adjustable arm\nLED bulb included"} value={form.features} onChange={(e) => set("features", e.target.value)} />
            </FormField>
            <FormField id="pf-price" label="Price (Rs.)" required error={errors.price}>
              <input id="pf-price" type="number" min="0" step="0.01" className={cls("price")} value={form.price} onChange={(e) => set("price", e.target.value)} aria-describedby="pf-price-error" />
            </FormField>
            <FormField id="pf-cat" label="Category" required error={errors.category}>
              <select id="pf-cat" className={`${selectClass} w-full !h-[46px] ${errors.category ? inputErrorClass : ""}`} value={form.category} onChange={(e) => set("category", e.target.value)} aria-describedby="pf-cat-error">
                <option value="">Select a category</option>{categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </FormField>
            <FormField id="pf-brand" label="Brand">
              <select id="pf-brand" className={`${selectClass} w-full !h-[46px]`} value={form.brand} onChange={(e) => set("brand", e.target.value)}>
                <option value="">No brand</option>{brands.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField id="pf-stock" label={product ? "Stock" : "Initial stock"} hint={hasVariants ? "Controlled by the product's options." : "Changes are recorded in the stock history."} error={errors.stock}>
              <input id="pf-stock" type="number" min="0" className={cls("stock")} disabled={hasVariants} value={hasVariants ? String(product?.available_stock) : form.stock} onChange={(e) => set("stock", e.target.value)} />
            </FormField>
            <FormField id="pf-low" label="Low-stock alert at" hint="Warn when stock is at or below this number.">
              <input id="pf-low" type="number" min="0" className={inputClass} value={form.low_stock_threshold} onChange={(e) => set("low_stock_threshold", e.target.value)} />
            </FormField>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Toggle checked={form.is_active} onChange={(v) => set("is_active", v)} label="Product active" />
              <span className="text-sm"><span className="font-semibold">{form.is_active ? "Active" : "Inactive"}</span> <span className="text-ink-500">— inactive products are hidden from the shop.</span></span>
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          {!product && (
            <Card title="Images">
              <div className="p-5">
                <ul className="grid grid-cols-3 gap-2">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="relative aspect-square overflow-hidden rounded-xl bg-ink-100">
                      { }
                      <img src={URL.createObjectURL(f)} alt={f.name} className="h-full w-full object-cover" />
                      <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-white p-1 shadow"><X size={12} /></button>
                      {i === 0 && <span className="absolute bottom-1 left-1 rounded-full bg-marigold px-1.5 text-[10px] font-bold">Cover</span>}
                    </li>
                  ))}
                  <li><button type="button" onClick={() => fileRef.current?.click()} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink-200 text-xs font-semibold text-ink-500 hover:border-ink hover:text-ink"><ImagePlus size={20} />Add</button></li>
                </ul>
                <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files)} />
              </div>
            </Card>
          )}
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className={`${primaryButton} flex-1`}>{busy && <LoaderCircle size={16} className="animate-spin" />}{product ? "Save changes" : "Create product"}</button>
            <button type="button" onClick={() => router.push("/admin/products")} className={outlineButton}>Back</button>
          </div>
        </div>
      </form>

      {product ? (
        <>
          <Gallery product={product} onChange={setProduct} />
          <VariantsManager product={product} onChange={setProduct} />
        </>
      ) : (
        <p className="rounded-2xl border border-dashed border-ink-200 p-5 text-sm text-ink-500">After you create the product you can add more images and manage its variations here.</p>
      )}
    </div>
  );
}
