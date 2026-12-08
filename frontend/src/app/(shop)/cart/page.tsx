"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleAlert, LockKeyhole, Trash2 } from "lucide-react";
import { useCart } from "../../../hooks/useCart";
import { useToast } from "../../../hooks/useToast";
import { getAccessToken } from "../../../utils/auth";
import { formatPrice } from "../../../utils/format";
import ProductImage from "../../../components/ProductImage";
import QuantitySelector from "../../../components/QuantitySelector";
import EmptyCart from "../../../components/EmptyCart";
import { CartSkeleton } from "../../../components/Skeletons";

function CartPage() {
  const { cartItems, total, fetchCart, removeFromCart, updateQuantity } =
    useCart();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    const loadCart = async () => {
      if (!getAccessToken()) {
        setError("Please log in to view your cart.");
        setLoading(false);
        return;
      }

      try {
        setError("");
        await fetchCart();
      } catch (err) {
        if (active) {
          setError("Unable to load your cart. Please try again.");
        }
        console.error("Cart loading error:", err);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadCart();

    return () => {
      active = false;
    };
  }, [fetchCart]);

  const handleQuantity = async (itemId: number, quantity: number) => {
    setBusyId(itemId);
    try {
      await updateQuantity(itemId, quantity);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (itemId: number, name?: string) => {
    setBusyId(itemId);
    try {
      await removeFromCart(itemId);
      toast.info(`${name || "Item"} removed from your cart`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <CartSkeleton />;
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-marigold-100">
          <LockKeyhole size={28} />
        </span>
        <h1 className="mt-5 text-2xl font-bold">Log in to see your cart</h1>
        <p className="mt-2 text-ink-500">{error}</p>
        <Link
          href="/login"
          className="mt-6 inline-flex h-12 items-center rounded-full bg-marigold px-8 font-semibold text-ink transition hover:bg-marigold-600"
        >
          Log in
        </Link>
      </div>
    );
  }

  const itemCount = cartItems.reduce(
    (sum, item) => sum + Number(item.quantity ?? item._quantity ?? 1),
    0,
  );
  // An item blocks checkout when it is out of stock or the quantity exceeds what is left
  const hasProblem = cartItems.some((item) => {
    const q = Number(item.quantity ?? item._quantity ?? 1);
    return item.available_stock !== undefined && item.available_stock < q;
  });

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 lg:py-14">
      <h1 className="text-4xl font-extrabold">Your Cart</h1>
      {cartItems.length > 0 && (
        <p className="mt-1 text-ink-500">
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </p>
      )}

      {cartItems.length === 0 ? (
        <EmptyCart />
      ) : (
        <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_22rem]">
          <ul className="divide-y divide-ink-100 border-y border-ink-100">
            {cartItems.map((item) => {
              const price = Number(
                item.product_price ?? item.price ?? item._price ?? 0,
              );
              const quantity = Number(item.quantity ?? item._quantity ?? 1);
              const busy = busyId === item.id;

              return (
                <li
                  key={item.id}
                  className={`flex gap-4 py-6 transition-opacity sm:gap-6 ${
                    busy ? "opacity-60" : ""
                  }`}
                >
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-ink-100 sm:h-28 sm:w-28">
                    <ProductImage
                      src={item.product_image}
                      alt={item.product_name || "Product"}
                      className="h-full w-full object-contain p-2 mix-blend-multiply"
                    />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="line-clamp-2 font-sans text-lg font-semibold leading-snug tracking-normal">
                          {item.product_name}
                        </h2>
                        {item.variant_name && (
                          <p className="text-sm font-medium text-ink-700">{item.variant_name}</p>
                        )}
                        <p className="text-sm text-ink-500">{formatPrice(price)}</p>
                        {item.available_stock !== undefined && item.available_stock < quantity && (
                          <p role="alert" className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-rhodo">
                            <CircleAlert size={15} />
                            {item.available_stock === 0
                              ? "Out of stock - remove to continue"
                              : `Only ${item.available_stock} left - reduce the quantity`}
                          </p>
                        )}
                      </div>
                      <p className="shrink-0 font-display text-lg font-bold">
                        {formatPrice(price * quantity)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <QuantitySelector
                        value={quantity}
                        onChange={(q) => handleQuantity(item.id, q)}
                        disabled={busy}
                        max={Math.max(1, Math.min(item.available_stock ?? 99, 99), item.available_stock === undefined ? 1 : quantity > (item.available_stock ?? 0) ? quantity : 1)}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemove(item.id, item.product_name)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-500 transition hover:bg-rhodo-100 hover:text-rhodo disabled:opacity-50"
                      >
                        <Trash2 size={16} />
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <aside className="rounded-3xl bg-ink p-7 text-white lg:sticky lg:top-28">
            <h2 className="text-xl font-bold">Order summary</h2>

            <dl className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between text-white/70">
                <dt>Items</dt>
                <dd>{itemCount}</dd>
              </div>
              <div className="flex justify-between text-white/70">
                <dt>Subtotal</dt>
                <dd>{formatPrice(total)}</dd>
              </div>
            </dl>

            <div className="mt-5 flex items-baseline justify-between border-t border-white/15 pt-5">
              <span className="text-lg font-bold">Total</span>
              <span className="font-display text-3xl font-extrabold text-marigold">
                {formatPrice(total)}
              </span>
            </div>

            <p className="mt-3 text-xs text-white/60">
              Shipping and coupons are calculated at checkout.
            </p>

            {hasProblem ? (
              <button
                type="button"
                disabled
                className="mt-7 flex h-14 w-full cursor-not-allowed items-center justify-center rounded-full bg-marigold/50 font-semibold text-ink"
              >
                Fix unavailable items to continue
              </button>
            ) : (
              <Link
                href="/checkout"
                className="mt-7 flex h-14 items-center justify-center rounded-full bg-marigold font-semibold text-ink transition hover:bg-marigold-600"
              >
                Proceed to Checkout
              </Link>
            )}
            <Link
              href="/"
              className="mt-3 block text-center text-sm text-white/70 underline-offset-4 hover:text-white hover:underline"
            >
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}

export default CartPage;
