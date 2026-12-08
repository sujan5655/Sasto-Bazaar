import type { Product } from "../types";

export type BadgeKind = "new" | "bestseller";

export const BADGE_LABEL: Record<BadgeKind, string> = {
  new: "New arrival",
  bestseller: "Best seller",
};

/** The ids of the most recently added products (highest ids). */
export const getNewestIds = (products: Product[], count = 4): number[] =>
  [...products]
    .sort((a, b) => b.id - a.id)
    .slice(0, count)
    .map((p) => p.id);

/**
 * Badge for a product. Uses `is_new` / `is_best_seller` from the API when
 * present; otherwise falls back to a simple rule so the UI has something to
 * show until the backend provides real flags.
 */
export const getBadge = (
  product: Product,
  newestIds: number[] = [],
): BadgeKind | null => {
  if (product.is_new !== undefined || product.is_best_seller !== undefined) {
    if (product.is_new) return "new";
    if (product.is_best_seller) return "bestseller";
    return null;
  }
  if (newestIds.includes(product.id)) return "new";
  if (product.id % 4 === 0) return "bestseller";
  return null;
};
