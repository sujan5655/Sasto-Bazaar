export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string;
  image?: string | null;
  parent?: number | null;
  is_active?: boolean;
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  description?: string;
  logo?: string | null;
  is_active?: boolean;
}

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export interface ProductImageData {
  id: number;
  image: string;
  alt_text: string;
  sort_order: number;
}

export interface ProductVariant {
  id: number;
  name: string;
  sku: string;
  /** Effective unit price (variant price, or the product price when not overridden). */
  price: number | string;
  stock: number;
  is_active: boolean;
}

export interface Product {
  id: number;
  name: string;
  price: number | string;
  image: string;
  description?: string;
  features?: string[];
  category?: Category | null;
  brand?: Brand | null;
  images?: ProductImageData[];
  variants?: ProductVariant[];
  stock?: number;
  stock_status?: StockStatus;
  low_stock_threshold?: number;
  average_rating?: number;
  review_count?: number;
  created_at?: string;
  // Optional flags – used when the backend provides them
  is_new?: boolean;
  is_best_seller?: boolean;
}

export interface CartItem {
  id: number;
  product?: number;
  variant?: number | null;
  variant_name?: string;
  product_name?: string;
  product_image?: string;
  product_price?: number | string;
  available_stock?: number;
  price?: number | string;
  _price?: number | string;
  quantity?: number;
  _quantity?: number;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  is_staff: boolean;
  date_joined: string;
}

// ---------------------------------------------------------------- checkout
export interface DeliveryMethod {
  id: number;
  code: string;
  name: string;
  description: string;
  price: number | string;
  free_over: number | string | null;
  estimated_days: string;
}

export interface CheckoutOptions {
  delivery_methods: DeliveryMethod[];
  payment_methods: { code: string; name: string; description: string }[];
  countries: string[];
}

export interface Address {
  id: number;
  label: string;
  full_name: string;
  phone: string;
  email: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  is_default: boolean;
}
export type AddressInput = Omit<Address, "id" | "is_default"> & { is_default?: boolean };

export interface Quote {
  subtotal: number | string;
  discount: number | string;
  shipping: number | string;
  total: number | string;
  delivery_method: string | null;
  coupon: {
    code: string;
    description: string;
    discount_type: "percentage" | "fixed";
    value: number | string;
  } | null;
  coupon_error: string | null;
  issues: { item_id: number; message: string }[];
  item_count: number;
}

// ------------------------------------------------------------------ orders
export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";
export type PaymentStatus = "pending" | "paid" | "refunded" | "cancelled";

export interface OrderItem {
  id: number;
  product: number | null;
  variant: number | null;
  product_name: string;
  variant_name: string;
  product_image: string | null;
  quantity: number;
  price: number | string;
  subtotal: number | string;
}

export interface OrderHistoryEntry {
  id: number;
  status: OrderStatus;
  status_display: string;
  note: string;
  changed_by_name: string;
  created_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  status: OrderStatus;
  status_display: string;
  payment_method: string;
  payment_status: PaymentStatus;
  payment_status_display: string;
  subtotal: number | string;
  shipping_charge: number | string;
  discount_amount: number | string;
  total_price: number | string;
  coupon_code: string;
  delivery_method_name: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_state: string;
  shipping_postal_code: string;
  shipping_country: string;
  notes: string;
  cancel_reason: string;
  created_at: string;
  updated_at: string;
  can_cancel: boolean;
  item_count: number;
  items: OrderItem[];
  history?: OrderHistoryEntry[];
}

export interface AccountSummary {
  user: User;
  total_orders: number;
  active_orders: number;
  delivered_orders: number;
  total_spent: number | string;
  address_count: number;
  review_count: number;
  recent_orders: Order[];
}

// ----------------------------------------------------------------- reviews
export type ReviewStatus = "pending" | "approved" | "rejected";

export interface Review {
  id: number;
  product: number;
  rating: number;
  title: string;
  comment: string;
  is_verified_purchase: boolean;
  status: ReviewStatus;
  user_name: string;
  is_mine: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReviewList {
  summary: { average: number; count: number; distribution: Record<"1" | "2" | "3" | "4" | "5", number> };
  results: Review[];
  has_more: boolean;
  my_review: Review | null;
  can_review: boolean;
  has_purchased: boolean;
}

// ------------------------------------------------------------------- admin
export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AdminCategory extends Category {
  product_count: number;
  parent_name: string | null;
}
export interface AdminBrand extends Brand {
  product_count: number;
}

export interface AdminProduct {
  id: number;
  name: string;
  description: string;
  features: string;
  price: number | string;
  category: number;
  category_name: string;
  brand: number | null;
  brand_name: string | null;
  image: string | null;
  images: ProductImageData[];
  variants: { id: number; name: string; sku: string; price: number | string | null; stock: number; is_active: boolean }[];
  stock: number;
  available_stock: number;
  stock_status: StockStatus;
  low_stock_threshold: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminOrder extends Omit<Order, "can_cancel" | "items" | "history"> {
  customer: { id: number; username: string; email: string } | null;
  allowed_transitions: OrderStatus[];
  items?: OrderItem[];
  history?: OrderHistoryEntry[];
}

export interface AdminCustomer {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
  order_count: number;
  total_spent: number | string;
}
export interface AdminCustomerDetail extends AdminCustomer {
  addresses: Omit<Address, "email">[];
  orders: AdminOrder[];
  review_count: number;
}

export type CouponStatus = "active" | "inactive" | "expired" | "scheduled" | "exhausted";
export interface AdminCoupon {
  id: number;
  code: string;
  description: string;
  discount_type: "percentage" | "fixed";
  value: number | string;
  min_purchase: number | string;
  max_discount: number | string | null;
  start_date: string | null;
  end_date: string | null;
  usage_limit: number | null;
  per_user_limit: number | null;
  is_active: boolean;
  created_at: string;
  times_used: number;
  total_discount: number | string;
  status: CouponStatus;
}
export interface CouponUsageRow {
  id: number;
  code: string;
  username: string;
  order_number: string;
  order_total: number | string;
  discount_amount: number | string;
  released: boolean;
  created_at: string;
}
export interface CouponPerformance {
  total_coupons: number;
  active_coupons: number;
  redemptions: number;
  total_discount: number | string;
  order_value: number | string;
  top: { id: number; code: string; redemptions: number; discount_given: number | string }[];
}

export interface AdminReview {
  id: number;
  product: number;
  product_name: string;
  username: string;
  rating: number;
  title: string;
  comment: string;
  is_verified_purchase: boolean;
  status: ReviewStatus;
  created_at: string;
  updated_at: string;
}

export interface InventoryRow {
  id: number;
  name: string;
  category_name: string;
  image: string | null;
  price: number | string;
  is_active: boolean;
  low_stock_threshold: number;
  available_stock: number;
  stock_status: StockStatus;
  stock_value: number | string;
  variants: { id: number; name: string; sku: string; price: number | string; stock: number; is_active: boolean }[];
}
export interface StockMovement {
  id: number;
  product: number;
  product_name: string;
  variant: number | null;
  variant_name: string;
  change: number;
  quantity_after: number;
  reason: "order" | "cancel" | "adjustment" | "restock" | "initial";
  reason_display: string;
  note: string;
  order_number: string;
  created_by_name: string;
  created_at: string;
}
export interface InventoryReport {
  total_products: number;
  total_units: number;
  stock_value: number | string;
  in_stock: number;
  low_stock: number;
  out_of_stock: number;
  units_sold_30d: number;
  by_category: { category: string; products: number; units: number; value: number | string }[];
  attention: { id: number; name: string; available_stock: number; stock_status: StockStatus; low_stock_threshold: number }[];
}

export interface DashboardData {
  total_revenue: number | string;
  collected_revenue: number | string;
  total_orders: number;
  total_customers: number;
  total_products: number;
  active_products: number;
  pending_orders: number;
  low_stock_count: number;
  revenue_30d: number | string;
  revenue_change_pct: number | null;
  orders_30d: number;
  orders_change_pct: number | null;
  average_order_value: number | string;
  pending_reviews: number;
  status_breakdown: Record<OrderStatus, number>;
  sales_chart: { date: string; revenue: number | string; orders: number }[];
  monthly_revenue: { month: string; revenue: number | string; orders: number }[];
  best_sellers: { product_id: number; product_name: string; units: number; revenue: number | string }[];
  low_stock: { id: number; name: string; available_stock: number; stock_status: StockStatus; low_stock_threshold: number }[];
  recent_orders: AdminOrder[];
}

// ---- AI assistant -----------------------------------------------------------
export interface ProductSuggestion extends Product {
  /** Why the assistant picked it (empty for plain search results). */
  reason?: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface RecommendResponse {
  message: string;
  products: ProductSuggestion[];
  ai: boolean;
}

export interface SupportMessage extends ChatTurn {
  id: number;
  created_at: string;
}

export interface AssistantOverview {
  conversations: number;
  conversations_today: number;
  requests: number;
  approved: number;
  denied: number;
  pending: number;
  refunds: number;
  cancellations: number;
}

export interface AssistantConversationRow {
  id: number;
  customer: string;
  customer_name: string;
  order_number: string;
  order_status: string;
  messages: number;
  last_message: string;
  manager_involved: boolean;
  risk_assessed: boolean;
  requests: number;
  updated_at: string;
  created_at: string;
}

export interface SupportRequestRow {
  id: number;
  order_number: string;
  customer: string;
  kind: "refund" | "cancellation";
  status: "pending" | "approved" | "denied";
  decided_by: string;
  reason: string;
  decision_note: string;
  created_at: string;
  decided_at: string | null;
  conversation: number | null;
}

export interface AgentLogRow {
  id: number;
  event_type: string;
  message: string;
  created_at: string;
}

export interface AssistantConversationDetail {
  id: number;
  customer: string;
  customer_name: string;
  customer_email: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  messages: SupportMessage[];
  logs: AgentLogRow[];
  requests: SupportRequestRow[];
}
