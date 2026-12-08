from django.urls import path

from . import admin_views, views

urlpatterns = [
    path('assistant/recommend/', views.recommend_products),
    path('assistant/orders/<str:order_number>/chat/', views.order_chat),
    path('admin/assistant/overview/', admin_views.overview),
    path('admin/assistant/conversations/', admin_views.conversations),
    path('admin/assistant/conversations/<int:pk>/', admin_views.conversation_detail),
    path('admin/assistant/requests/', admin_views.requests_list),
]
