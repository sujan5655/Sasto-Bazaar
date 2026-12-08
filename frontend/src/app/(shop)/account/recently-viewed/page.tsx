"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock, Trash2 } from "lucide-react";
import { api } from "../../../../utils/api";
import { clearRecentlyViewed, getRecentlyViewed } from "../../../../utils/recentlyViewed";
import ProductCard from "../../../../components/ProductCard";
import { EmptyState, ErrorState } from "../../../../components/ui/States";
import { ProductGridSkeleton } from "../../../../components/Skeletons";
import type { Product } from "../../../../types";

export default function RecentlyViewedPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const ids = getRecentlyViewed();
    if (!ids.length) { setProducts([]); return; }
    setError(null);
    api.get<Product[]>("/api/products/", { ids: ids.join(",") })
      .then((list) => setProducts(ids.map((id) => list.find((p) => p.id === id)).filter((p): p is Product => !!p)))
      .catch((e: Error) => setError(e.message));
  }, [tick]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">Recently viewed</h1>
          <p className="mt-1 text-ink-500">Products you looked at on this device.</p>
        </div>
        {products && products.length > 0 && (
          <button type="button" onClick={() => { clearRecentlyViewed(); setProducts([]); }} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-ink-500 hover:bg-white hover:text-rhodo">
            <Trash2 size={15} /> Clear history
          </button>
        )}
      </div>
      <div className="mt-6">
        {error ? <ErrorState message={error} onRetry={() => setTick((t) => t + 1)} /> : products === null ? <ProductGridSkeleton count={3} /> : products.length === 0 ? (
          <EmptyState icon={Clock} title="Nothing here yet" description="Products you open will appear here." action={<Link href="/" className="inline-flex h-11 items-center rounded-full bg-marigold px-6 text-sm font-semibold text-ink hover:bg-marigold-600">Browse products</Link>} />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}
