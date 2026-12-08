"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleAlert, SearchX } from "lucide-react";
import ProductCard from "../../components/ProductCard";
import SectionHeading from "../../components/SectionHeading";
import { ProductGridSkeleton } from "../../components/Skeletons";
import Hero from "../../components/home/Hero";
import PromoBanners from "../../components/home/PromoBanners";
import FeaturedCategories from "../../components/home/FeaturedCategories";
import type { Product } from "../../types";
import { getBadge, getNewestIds } from "../../utils/product";

type SortKey = "featured" | "newest" | "price-asc" | "price-desc";

function ProductList() {
  const searchParams = useSearchParams();
  const query = (searchParams.get("q") ?? "").trim();
  const category = searchParams.get("category");

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [sort, setSort] = useState<SortKey>("featured");

  const BASEURL = process.env.NEXT_PUBLIC_DJANGO_BASE_URL;

  useEffect(() => {
    setLoading(true);
    setError(null);

    fetch(`${BASEURL}/api/products/`)
      .then((res) => {
        if (!res.ok) {
          throw new Error("Failed to fetch products");
        }
        return res.json();
      })
      .then((data) => {
        setProducts(data);
      })
      .catch((error) => {
        setError(error.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [BASEURL, reloadKey]);

  const newestIds = useMemo(() => getNewestIds(products), [products]);
  const freshArrivals = useMemo(
    () =>
      newestIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => !!p),
    [newestIds, products],
  );

  const visible = useMemo(() => {
    const hasCategories = products.some((p) => p.category);
    const q = query.toLowerCase();

    const filtered = products.filter((p) => {
      if (q && !`${p.name} ${p.description ?? ""}`.toLowerCase().includes(q)) {
        return false;
      }
      if (category && hasCategories) {
        const wanted = category.toLowerCase();
        return (
          p.category?.name.toLowerCase() === wanted ||
          p.category?.slug.toLowerCase() === wanted
        );
      }
      return true;
    });

    const price = (p: Product) => Number(p.price) || 0;
    if (sort === "newest") return [...filtered].sort((a, b) => b.id - a.id);
    if (sort === "price-asc") return [...filtered].sort((a, b) => price(a) - price(b));
    if (sort === "price-desc") return [...filtered].sort((a, b) => price(b) - price(a));
    return filtered;
  }, [products, query, category, sort]);

  const searching = query.length > 0;

  const productsSection = (
    <section id="products" className="mx-auto max-w-6xl px-5 py-12">
      <SectionHeading
        title={searching ? `Results for “${query}”` : "All products"}
        description={
          loading || error
            ? undefined
            : `${visible.length} ${visible.length === 1 ? "item" : "items"}`
        }
      >
        {!loading && !error && products.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-ink-500">
            Sort by
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="h-10 rounded-full border border-ink-200 bg-white px-4 font-semibold text-ink outline-none focus:border-ink"
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </label>
        )}
      </SectionHeading>

      {loading ? (
        <ProductGridSkeleton />
      ) : error ? (
        <div className="mx-auto flex max-w-md flex-col items-center rounded-3xl bg-white px-6 py-12 text-center">
          <CircleAlert size={32} className="text-rhodo" />
          <h3 className="mt-3 text-xl font-bold">We could not load the products</h3>
          <p className="mt-1 text-ink-500">
            {error}. Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-5 h-11 rounded-full bg-ink px-6 text-sm font-semibold text-white transition hover:bg-ink-700"
          >
            Try again
          </button>
        </div>
      ) : visible.length > 0 ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {visible.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              badge={getBadge(product, newestIds)}
            />
          ))}
        </div>
      ) : (
        <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
          <SearchX size={36} className="text-ink-300" />
          <h3 className="mt-3 text-xl font-bold">
            {searching ? `No products match “${query}”` : "No products available"}
          </h3>
          <p className="mt-1 text-ink-500">
            {searching
              ? "Try a different word or browse everything."
              : "Check back soon for new arrivals."}
          </p>
          {searching && (
            <Link
              href="/"
              className="mt-5 inline-flex h-11 items-center rounded-full bg-marigold px-6 text-sm font-semibold text-ink transition hover:bg-marigold-600"
            >
              Browse all products
            </Link>
          )}
        </div>
      )}
    </section>
  );

  // Search results view: skip the marketing sections
  if (searching) return productsSection;

  return (
    <>
      <Hero featured={freshArrivals[0]} />
      <PromoBanners />
      <FeaturedCategories active={category} />

      {(loading || freshArrivals.length > 0) && (
        <section id="fresh" className="mx-auto max-w-6xl px-5 py-12">
          <SectionHeading
            title="Fresh arrivals"
            description="The newest additions to the shop."
          />
          {loading ? (
            <ProductGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
              {freshArrivals.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  badge={getBadge(product, newestIds)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {productsSection}
    </>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<ProductGridSkeleton />}>
      <ProductList />
    </Suspense>
  );
}
