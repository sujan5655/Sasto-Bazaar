"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { useApi } from "../../../../hooks/useApi";
import { useAppSelector } from "../../../../store/hooks";
import ProductCard from "../../../../components/ProductCard";
import { EmptyState, ErrorState } from "../../../../components/ui/States";
import { ProductGridSkeleton } from "../../../../components/Skeletons";
import type { Product } from "../../../../types";

export default function WishlistPage() {
  const ids = useAppSelector((s) => s.wishlist.ids);
  const key = ids.join(",");
  const { data, loading, error, reload } = useApi<Product[]>(ids.length ? "/api/products/" : null, { ids: key });
  // removing an item (heart toggle) updates `ids`; hide it immediately
  const products = (data ?? []).filter((p) => ids.includes(p.id));

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Your wishlist</h1>
      <p className="mt-1 text-ink-500">Products you saved for later. Tap the heart to remove one.</p>
      <div className="mt-6">
        {ids.length === 0 ? (
          <EmptyState icon={Heart} title="Your wishlist is empty" description="Save products you love and find them here." action={<Link href="/" className="inline-flex h-11 items-center rounded-full bg-marigold px-6 text-sm font-semibold text-ink hover:bg-marigold-600">Browse products</Link>} />
        ) : loading ? (
          <ProductGridSkeleton count={Math.min(ids.length, 6)} />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}
