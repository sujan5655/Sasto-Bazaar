"use client";

import { Heart } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { toggleWishlist } from "../store/wishlistSlice";
import { useToast } from "../hooks/useToast";

export default function WishlistButton({
  productId,
  className = "",
}: {
  productId: number;
  className?: string;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const saved = useAppSelector((state) => state.wishlist.ids.includes(productId));

  const handleClick = () => {
    dispatch(toggleWishlist(productId));
    if (saved) toast.info("Removed from your wishlist");
    else toast.success("Saved to your wishlist");
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/90 backdrop-blur transition hover:bg-white ${
        saved ? "text-rhodo" : "text-ink-500 hover:text-rhodo"
      } ${className}`}
    >
      <Heart
        size={19}
        className={saved ? "animate-pop fill-current" : ""}
        key={saved ? "on" : "off"}
      />
    </button>
  );
}
