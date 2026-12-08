"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";
import {
  Check,
  ChevronRight,
  CircleAlert,
  Star,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useCart } from "../../../../hooks/useCart";
import { useToast } from "../../../../hooks/useToast";
import { getAccessToken } from "../../../../utils/auth";
import { formatPrice } from "../../../../utils/format";
import { getBadge } from "../../../../utils/product";
import type { Product, ProductVariant } from "../../../../types";
import { StarRating } from "../../../../components/ui/StarRating";
import StatusBadge from "../../../../components/ui/StatusBadge";
import { STOCK_STATUS } from "../../../../utils/status";
import SuggestionCard from "../../../../components/assistant/SuggestionCard";
import { useApi } from "../../../../hooks/useApi";
import ReviewsSection from "../../../../components/reviews/ReviewsSection";
import { trackProductView } from "../../../../utils/recentlyViewed";
import ProductImage from "../../../../components/ProductImage";
import ProductBadge from "../../../../components/ProductBadge";
import WishlistButton from "../../../../components/WishlistButton";
import QuantitySelector from "../../../../components/QuantitySelector";
import { ProductDetailSkeleton } from "../../../../components/Skeletons";

const MAX_QUANTITY = 10;

const PERKS = [
  { icon: Truck, text: "Home delivery" },
  { icon: ShieldCheck, text: "Cash on delivery" },
  { icon: RefreshCw, text: "Easy returns" },
];

function ProductDetails() {
  const BASEURL = process.env.NEXT_PUBLIC_DJANGO_BASE_URL;

  const { id } = useParams<{ id: string }>();
  const related = useApi<Product[]>(`/api/products/${id}/related/`);
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [quantity, setQuantity] = useState(1);
  const [variantId, setVariantId] = useState<number | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const { addToCart } = useCart();
  const toast = useToast();

  const fetchProduct = useCallback(
    async (silent = false) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }
        const response = await fetch(`${BASEURL}/api/products/${id}/`);
        if (!response.ok) {
          throw new Error("Failed to fetch product");
        }
        setProduct(await response.json());
      } catch (error) {
        if (!silent) setError((error as Error).message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [BASEURL, id],
  );

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct, reloadKey]);

  useEffect(() => {
    if (product) trackProductView(product.id);
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return <ProductDetailSkeleton />;
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">
        <CircleAlert size={36} className="text-rhodo" />
        <h1 className="mt-4 text-2xl font-bold">We could not load this product</h1>
        <p className="mt-2 text-ink-500">{error}. Try again, or go back to the shop.</p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="h-11 rounded-full bg-ink px-6 text-sm font-semibold text-white transition hover:bg-ink-700"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center rounded-full border border-ink-200 px-6 text-sm font-semibold transition hover:border-ink"
          >
            Back to shop
          </Link>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <h1 className="text-2xl font-bold">Product not found</h1>
        <p className="mt-2 text-ink-500">It may have been removed from the shop.</p>
        <Link
          href="/"
          className="mt-6 inline-flex h-11 items-center rounded-full bg-marigold px-6 text-sm font-semibold text-ink transition hover:bg-marigold-600"
        >
          Back to shop
        </Link>
      </div>
    );
  }

  const badge = getBadge(product);
  const variants: ProductVariant[] = product.variants ?? [];
  const hasVariants = variants.length > 0;
  const variant = variants.find((v) => v.id === variantId) ?? null;
  const unitPrice = variant ? variant.price : product.price;
  // stock that applies to what is selected right now
  const stock = hasVariants ? (variant ? variant.stock : null) : (product.stock ?? 0);
  const soldOut = (product.stock ?? 0) <= 0;
  const maxQty = stock === null ? MAX_QUANTITY : Math.max(1, Math.min(MAX_QUANTITY, stock));
  const gallery = (product.images?.length ? product.images.map((i) => i.image) : [product.image]).filter(Boolean);
  const stockStatus = product.stock_status;

  const handleAddToCart = async () => {
    if (!getAccessToken()) {
      toast.info("Log in to add items to your cart");
      router.push(`/login?next=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }
    if (hasVariants && !variant) {
      toast.info("Please choose an option first");
      return;
    }

    setAdding(true);
    try {
      await addToCart({ productId: product.id, quantity, variantId: variant?.id ?? null });
      toast.success(
        `${quantity > 1 ? `${quantity} × ` : ""}${product.name} added to your cart`,
      );
      setAdded(true);
      setTimeout(() => setAdded(false), 1800);
      fetchProduct(true);
    } catch (error) {
      toast.error((error as Error).message || "Could not add to cart");
    } finally {
      setAdding(false);
    }
  };

  const rating = product.average_rating ?? 0;
  const reviewCount = product.review_count ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 lg:py-12">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-ink-500">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <ChevronRight size={14} />
        {product.category && (
          <>
            <Link href={`/?category=${encodeURIComponent(product.category.slug)}#products`} className="hover:text-ink">
              {product.category.name}
            </Link>
            <ChevronRight size={14} />
          </>
        )}
        <span className="truncate text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        {/* Image gallery */}
        <div>
          <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-ink-100 lg:aspect-[4/5]">
            <ProductImage
              key={gallery[activeImage] ?? "none"}
              src={gallery[activeImage] ?? product.image}
              alt={product.name}
              className="h-full w-full object-contain p-8 mix-blend-multiply sm:p-12"
            />
            {badge && <ProductBadge kind={badge} className="absolute left-5 top-5" />}
            <WishlistButton productId={product.id} className="absolute right-5 top-5 !h-11 !w-11" />
          </div>
          {gallery.length > 1 && (
            <ul className="mt-3 flex gap-3 overflow-x-auto pb-1" aria-label="Product images">
              {gallery.map((src, i) => (
                <li key={`${src}-${i}`}>
                  <button
                    type="button"
                    onClick={() => setActiveImage(i)}
                    aria-label={`Show image ${i + 1}`}
                    aria-current={i === activeImage}
                    className={`h-20 w-20 overflow-hidden rounded-2xl bg-ink-100 transition ${i === activeImage ? "ring-2 ring-ink" : "opacity-70 hover:opacity-100"}`}
                  >
                    <ProductImage src={src} alt="" className="h-full w-full object-contain p-1.5 mix-blend-multiply" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Info */}
        <div className="flex flex-col justify-center">
          {(product.brand || product.category) && (
            <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-500">
              {product.brand?.name ?? product.category?.name}
            </p>
          )}
          <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">
            {product.name}
          </h1>

          <a href="#reviews" className="mt-3 inline-flex w-fit items-center gap-2 text-sm text-ink-500 hover:text-ink">
            {reviewCount > 0 ? (
              <>
                <StarRating value={rating} size={17} />
                <span className="font-semibold text-ink">{rating.toFixed(1)}</span>
                <span>({reviewCount} {reviewCount === 1 ? "review" : "reviews"})</span>
              </>
            ) : (
              <>
                <Star size={17} className="text-ink-300" /> No reviews yet — write the first
              </>
            )}
          </a>

          <p className="mt-4 font-display text-3xl font-bold">
            {formatPrice(unitPrice)}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {stockStatus && <StatusBadge meta={STOCK_STATUS[stockStatus]} showIcon={false} />}
            {stockStatus === "low_stock" && <span className="text-sm font-medium text-amber-ink">Only {product.stock} left</span>}
          </div>

          {product.description && (
            <p className="mt-6 max-w-prose leading-relaxed text-ink-500">
              {product.description}
            </p>
          )}

          {(product.features?.length ?? 0) > 0 && (
            <div className="mt-6">
              <h2 className="mb-2 text-sm font-semibold">Key features</h2>
              <ul className="space-y-1.5 text-sm text-ink-700">
                {product.features!.map((f) => <li key={f} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-leaf" aria-hidden /> {f}</li>)}
              </ul>
            </div>
          )}

          {hasVariants && (
            <fieldset className="mt-6">
              <legend className="mb-2 text-sm font-semibold">Choose an option</legend>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const out = v.stock <= 0;
                  const selected = v.id === variantId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={out}
                      aria-pressed={selected}
                      onClick={() => { setVariantId(v.id); setQuantity(1); }}
                      className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        selected ? "border-ink bg-ink text-white" : "border-ink-200 bg-white hover:border-ink"
                      } ${out ? "cursor-not-allowed line-through opacity-40 hover:border-ink-200" : ""}`}
                    >
                      {v.name}
                    </button>
                  );
                })}
              </div>
              {variant && variant.stock <= (product.low_stock_threshold ?? 5) && variant.stock > 0 && (
                <p className="mt-2 text-sm font-medium text-amber-ink">Only {variant.stock} left in this option</p>
              )}
            </fieldset>
          )}

          {soldOut ? (
            <p className="mt-8 rounded-2xl bg-rhodo-100 px-5 py-4 text-sm font-semibold text-rhodo sm:max-w-sm">
              This product is currently out of stock.
            </p>
          ) : (
            <>
              <div className="mt-8 flex items-center gap-4">
                <span className="text-sm font-semibold">Quantity</span>
                <QuantitySelector
                  value={Math.min(quantity, maxQty)}
                  onChange={setQuantity}
                  max={maxQty}
                  disabled={adding}
                />
              </div>

              <button
                onClick={handleAddToCart}
                disabled={adding}
                className={`mt-6 inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full text-base font-semibold transition disabled:cursor-wait sm:max-w-sm ${
                  added
                    ? "bg-ink text-marigold"
                    : "bg-marigold text-ink hover:bg-marigold-600"
                }`}
              >
                {adding ? (
                  <LoaderCircle size={20} className="animate-spin" />
                ) : added ? (
                  <Check size={20} />
                ) : (
                  <ShoppingBag size={20} />
                )}
                {adding ? "Adding..." : added ? "Added to cart" : "Add to Cart"}
              </button>
            </>
          )}

          <ul className="mt-10 grid gap-3 border-t border-ink-200 pt-6 text-sm text-ink-500 sm:grid-cols-3">
            {PERKS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2.5">
                <Icon size={18} className="shrink-0 text-ink" />
                {text}
              </li>
            ))}
          </ul>

          <div className="mt-6">
            <Link href="/" className="text-sm font-semibold text-ink hover:underline">
              &larr; Back to Home
            </Link>
          </div>
        </div>
      </div>

      {related.data && related.data.length > 0 && (
        <section className="mt-14" aria-labelledby="related-h">
          <h2 id="related-h" className="mb-5 text-2xl font-extrabold">You may also like</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.data.map((p) => <SuggestionCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      <ReviewsSection productId={product.id} onChanged={() => fetchProduct(true)} />
    </div>
  );
}

export default ProductDetails;
