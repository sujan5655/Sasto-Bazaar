import {
  CircleCheck,
  CircleX,
  Clock,
  Cog,
  PackageCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";
import type { OrderStatus, PaymentStatus, ReviewStatus, StockStatus, CouponStatus } from "../types";

export interface StatusMeta {
  label: string;
  /** Tailwind classes for the pill (background + text). */
  tone: string;
  icon?: LucideIcon;
}

export const ORDER_STATUS: Record<OrderStatus, StatusMeta> = {
  pending: { label: "Pending", tone: "bg-marigold-100 text-amber-ink", icon: Clock },
  confirmed: { label: "Confirmed", tone: "bg-sky-100 text-sky", icon: CircleCheck },
  processing: { label: "Processing", tone: "bg-ink-100 text-ink-700", icon: Cog },
  shipped: { label: "Shipped", tone: "bg-sky-100 text-sky", icon: Truck },
  delivered: { label: "Delivered", tone: "bg-leaf-100 text-leaf", icon: PackageCheck },
  cancelled: { label: "Cancelled", tone: "bg-rhodo-100 text-rhodo", icon: CircleX },
};

/** The order the customer sees on the tracking timeline (cancelled is a branch, not a step). */
export const ORDER_STEPS: OrderStatus[] = ["pending", "confirmed", "processing", "shipped", "delivered"];

export const PAYMENT_STATUS: Record<PaymentStatus, StatusMeta> = {
  pending: { label: "Payment pending", tone: "bg-marigold-100 text-amber-ink" },
  paid: { label: "Paid", tone: "bg-leaf-100 text-leaf" },
  refunded: { label: "Refunded", tone: "bg-ink-100 text-ink-700" },
  cancelled: { label: "Not charged", tone: "bg-ink-100 text-ink-500" },
};

export const REVIEW_STATUS: Record<ReviewStatus, StatusMeta> = {
  pending: { label: "Pending", tone: "bg-marigold-100 text-amber-ink" },
  approved: { label: "Approved", tone: "bg-leaf-100 text-leaf" },
  rejected: { label: "Rejected", tone: "bg-rhodo-100 text-rhodo" },
};

export const STOCK_STATUS: Record<StockStatus, StatusMeta> = {
  in_stock: { label: "In stock", tone: "bg-leaf-100 text-leaf" },
  low_stock: { label: "Low stock", tone: "bg-marigold-100 text-amber-ink" },
  out_of_stock: { label: "Out of stock", tone: "bg-rhodo-100 text-rhodo" },
};

export const COUPON_STATUS: Record<CouponStatus, StatusMeta> = {
  active: { label: "Active", tone: "bg-leaf-100 text-leaf" },
  inactive: { label: "Inactive", tone: "bg-ink-100 text-ink-500" },
  expired: { label: "Expired", tone: "bg-rhodo-100 text-rhodo" },
  scheduled: { label: "Scheduled", tone: "bg-sky-100 text-sky" },
  exhausted: { label: "Used up", tone: "bg-marigold-100 text-amber-ink" },
};

export const REQUEST_STATUS: Record<"pending" | "approved" | "denied", StatusMeta> = {
  pending: { label: "Pending", tone: "bg-marigold-100 text-amber-ink" },
  approved: { label: "Approved", tone: "bg-leaf-100 text-leaf" },
  denied: { label: "Denied", tone: "bg-rhodo-100 text-rhodo" },
};
