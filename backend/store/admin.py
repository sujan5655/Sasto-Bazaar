from django.contrib import admin
from .models import (
  Address, Brand, Cart, CartItem, Category, Coupon, CouponUsage, DeliveryMethod, Order, OrderItem,
  OrderStatusHistory, Product, ProductImage, ProductVariant, Review, StockMovement, UserProfile,
)

class OrderItemInline(admin.TabularInline):
  model = OrderItem
  extra = 0

class ImageInline(admin.TabularInline):
  model = ProductImage
  extra = 0

class VariantInline(admin.TabularInline):
  model = ProductVariant
  extra = 0

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
  list_display = ('name', 'category', 'brand', 'price', 'stock', 'is_active')
  list_filter = ('is_active', 'category', 'brand')
  search_fields = ('name',)
  inlines = [ImageInline, VariantInline]

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
  list_display = ('order_number', 'user', 'status', 'payment_status', 'total_price', 'created_at')
  list_filter = ('status', 'payment_status')
  search_fields = ('order_number', 'contact_name', 'contact_email')
  inlines = [OrderItemInline]

@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
  list_display = ('code', 'discount_type', 'value', 'is_active', 'end_date')

admin.site.register(Category)
admin.site.register(Brand)
admin.site.register(OrderItem)
admin.site.register(OrderStatusHistory)
admin.site.register(UserProfile)
admin.site.register(Address)
admin.site.register(Cart)
admin.site.register(CartItem)
admin.site.register(CouponUsage)
admin.site.register(DeliveryMethod)
admin.site.register(Review)
admin.site.register(StockMovement)
