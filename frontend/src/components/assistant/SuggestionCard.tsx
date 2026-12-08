"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, ShoppingBag, Sparkles } from "lucide-react";
import type { ProductSuggestion } from "../../types";
import { formatPrice } from "../../utils/format";
import { getAccessToken } from "../../utils/auth";
import { useCart } from "../../hooks/useCart";
import { useToast } from "../../hooks/useToast";
import { StarRating } from "../ui/StarRating";
import StatusBadge from "../ui/StatusBadge";
import { STOCK_STATUS } from "../../utils/status";
import ProductImage from "../ProductImage";

interface Props {
  product: ProductSuggestion;
  /** "compact" is used inside the chat panel, "full" for the You may also like grid. */
  variant?: "compact" | "full";
  onNavigate?: () => void;
}

/** A product suggestion with its photo, key features, description and quick actions. */
export default function SuggestionCard({ product, variant = "full", onNavigate }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);
  const outOfStock = product.stock_status === "out_of_stock";
  const hasVariants = (product.variants?.length ?? 0) > 0;
  const features = (product.features ?? []).slice(0, variant === "compact" ? 3 : 4);
  const compact = variant === "compact";

  const add = async () => {
    if (!getAccessToken()) {
      toast.info("Log in to add items to your cart");
      router.push("/login");
      return;
    }
    if (hasVariants) {
      onNavigate?.();
      router.push(`/product/${product.id}`);
      return;
    }
    setAdding(true);
    try {
      await addToCart(product.id);
      toast.success(`${product.name} added to your cart`);
    } catch (e) {
      toast.error((e as Error).message || "Could not add to cart");
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white">
      <Link href={`/product/${product.id}`} onClick={onNavigate} className={`block bg-ink-50 ${compact ? "h-36" : "h-48"}`} aria-label={`View ${product.name}`}>
        <ProductImage src={product.image} alt={product.name} className="h-full w-full object-contain p-3" />
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/product/${product.id}`} onClick={onNavigate} className="font-bold leading-snug hover:underline">{product.name}</Link>
          <span className="shrink-0 font-display font-bold">{formatPrice(product.price)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {product.category?.name && <span className="text-ink-500">{product.category.name}</span>}
          {(product.review_count ?? 0) > 0 && <span className="inline-flex items-center gap-1 text-ink-500"><StarRating value={product.average_rating ?? 0} size={13} /> ({product.review_count})</span>}
          {product.stock_status && <StatusBadge meta={STOCK_STATUS[product.stock_status]} showIcon={false} />}
        </div>
        {product.reason && (
          <p className="flex gap-1.5 rounded-xl bg-marigold-100 px-3 py-2 text-xs font-medium text-amber-ink"><Sparkles size={14} className="mt-0.5 shrink-0" aria-hidden /> {product.reason}</p>
        )}
        {features.length > 0 && (
          <ul className="space-y-1 text-xs text-ink-700">
            {features.map((f) => <li key={f} className="flex gap-1.5"><Check size={13} className="mt-0.5 shrink-0 text-leaf" aria-hidden /> {f}</li>)}
          </ul>
        )}
        {product.description && <p className="line-clamp-2 text-xs leading-relaxed text-ink-500">{product.description}</p>}
        <div className="mt-auto flex gap-2 pt-2">
          <Link href={`/product/${product.id}`} onClick={onNavigate} className="inline-flex h-9 flex-1 items-center justify-center rounded-full border border-ink-200 text-xs font-semibold transition hover:border-ink">Details</Link>
          <button type="button" onClick={add} disabled={adding || outOfStock} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-ink text-xs font-semibold text-white transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50">
            {adding ? <LoaderCircle size={14} className="animate-spin" /> : <ShoppingBag size={14} />}
            {outOfStock ? "Sold out" : hasVariants ? "Choose option" : "Add to cart"}
          </button>
        </div>
      </div>
    </article>
  );
}
