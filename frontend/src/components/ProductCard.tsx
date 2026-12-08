"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, ShoppingBag, Star } from "lucide-react";
import type { Product } from "../types";
import type { BadgeKind } from "../utils/product";
import { formatPrice } from "../utils/format";
import { getAccessToken } from "../utils/auth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import ProductImage from "./ProductImage";
import ProductBadge from "./ProductBadge";
import WishlistButton from "./WishlistButton";

interface ProductCardProps {
  product: Product;
  badge?: BadgeKind | null;
}

function ProductCard({ product, badge = null }: ProductCardProps) {
  const router = useRouter();
  const { addToCart } = useCart();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const outOfStock = product.stock_status === "out_of_stock";
  const hasVariants = (product.variants?.length ?? 0) > 0;

  const handleQuickAdd = async () => {
    if (!getAccessToken()) {
      toast.info("Log in to add items to your cart");
      router.push("/login");
      return;
    }

    if (hasVariants) {
      router.push(`/product/${product.id}`);
      return;
    }

    setAdding(true);
    try {
      await addToCart(product.id);
      toast.success(`${product.name} added to your cart`);
    } catch (error) {
      toast.error((error as Error).message || "Could not add to cart");
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="group">
      <div className="relative">
        <Link
          href={`/product/${product.id}`}
          tabIndex={-1}
          aria-hidden="true"
          className="block aspect-[4/5] overflow-hidden rounded-2xl bg-ink-100"
        >
          <ProductImage
            src={product.image}
            alt={product.name}
            className="h-full w-full object-contain p-5 mix-blend-multiply transition duration-500 ease-out group-hover:scale-105"
          />
        </Link>

        {badge && <ProductBadge kind={badge} className="absolute left-3 top-3" />}
        <WishlistButton productId={product.id} className="absolute right-3 top-3" />

        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={adding || outOfStock}
          aria-label={
            outOfStock
              ? `${product.name} is out of stock`
              : hasVariants
                ? `Choose options for ${product.name}`
                : `Add ${product.name} to cart`
          }
          className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white shadow-lg shadow-ink/20 transition hover:bg-ink-700 focus-visible:translate-y-0 focus-visible:opacity-100 disabled:opacity-70 lg:translate-y-2 lg:opacity-0 lg:group-hover:translate-y-0 lg:group-hover:opacity-100"
        >
          {adding ? (
            <LoaderCircle size={18} className="animate-spin" />
          ) : (
            <ShoppingBag size={18} />
          )}
        </button>
      </div>

      <Link href={`/product/${product.id}`} className="mt-3 block">
        <h3 className="truncate font-sans text-base font-semibold tracking-normal">
          {product.name}
        </h3>
        <p className="mt-0.5 flex items-center gap-2 font-medium text-ink-500">
          {formatPrice(product.price)}
          {outOfStock && (
            <span className="rounded-full bg-rhodo-100 px-2 py-0.5 text-xs font-semibold text-rhodo">
              Out of stock
            </span>
          )}
        </p>
        {!!product.review_count && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-500">
            <Star size={13} className="fill-marigold text-marigold" strokeWidth={0} />
            <span className="font-semibold text-ink">{(product.average_rating ?? 0).toFixed(1)}</span>
            ({product.review_count})
          </p>
        )}
      </Link>
    </article>
  );
}

export default ProductCard;
