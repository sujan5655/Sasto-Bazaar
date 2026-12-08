from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import admin_views, shop_views, views

admin_router = DefaultRouter()
admin_router.register('products', admin_views.AdminProductViewSet, basename='admin-product')
admin_router.register('categories', admin_views.AdminCategoryViewSet, basename='admin-category')
admin_router.register('brands', admin_views.AdminBrandViewSet, basename='admin-brand')
admin_router.register('orders', admin_views.AdminOrderViewSet, basename='admin-order')
admin_router.register('customers', admin_views.AdminCustomerViewSet, basename='admin-customer')
admin_router.register('coupons', admin_views.AdminCouponViewSet, basename='admin-coupon')
admin_router.register('reviews', admin_views.AdminReviewViewSet, basename='admin-review')

urlpatterns = [
  # --- auth -------------------------------------------------------------
  path('register/', views.register_view),
  path('token/', views.LoginView.as_view(), name='token_obtain_pair'),
  path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
  path('auth/me/', shop_views.me),
  path('auth/change-password/', shop_views.change_password),
  path('account/summary/', shop_views.account_summary),

  # --- catalogue --------------------------------------------------------
  path('products/', views.get_products),
  path('products/<int:pk>/', views.get_product),
  path('health/', views.health),
  path('products/<int:pk>/related/', views.related_products),
  path('products/<int:pk>/reviews/', shop_views.product_reviews),
  path('categories/', views.get_categories),
  path('brands/', views.get_brands),
  path('reviews/<int:pk>/', shop_views.review_detail),

  # --- cart -------------------------------------------------------------
  path('cart/', views.get_cart),
  path('cart/add/', views.add_to_cart),
  path('cart/remove/', views.remove_from_cart),
  path('cart/update/', views.update_cart_quantity),
  path('cart/create/', shop_views.create_order),  # legacy alias

  # --- checkout & orders ------------------------------------------------
  path('checkout/options/', shop_views.checkout_options),
  path('checkout/quote/', shop_views.checkout_quote),
  path('orders/', shop_views.orders),
  path('orders/create/', shop_views.create_order),  # legacy alias
  path('orders/<str:number>/', shop_views.order_detail),
  path('orders/<str:number>/cancel/', shop_views.order_cancel),

  # --- addresses --------------------------------------------------------
  path('addresses/', shop_views.addresses),
  path('addresses/<int:pk>/', shop_views.address_detail),
  path('addresses/<int:pk>/default/', shop_views.address_set_default),

  # --- administrator ----------------------------------------------------
  path('admin/dashboard/', admin_views.dashboard),
  path('admin/inventory/', admin_views.inventory_list),
  path('admin/inventory/movements/', admin_views.inventory_movements),
  path('admin/inventory/report/', admin_views.inventory_report),
  path('admin/inventory/<int:pk>/adjust/', admin_views.inventory_adjust),
  path('admin/', include(admin_router.urls)),
]
