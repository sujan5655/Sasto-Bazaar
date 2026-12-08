"""Catalogue, cart and authentication endpoints (the original API, hardened and extended)."""
from django.db.models import Avg, Count, Q
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView

from .cache import cached_response
from .models import Brand, Cart, CartItem, Category, Product, ProductVariant, Review
from .serializers import (
  BrandSerializer, CartItemSerializer, CartSerializer, CategorySerializer,
  ProductSerializer, RegisterSerializer, UserSerializer,
)

MAX_CART_QUANTITY = 99


def public_products():
  """Active products with rating aggregates and related rows loaded in a fixed number of queries."""
  approved=Q(reviews__status=Review.APPROVED)
  return (Product.objects.filter(is_active=True)
          .select_related('category','brand')
          .prefetch_related('images','variants')
          .annotate(avg_rating=Avg('reviews__rating',filter=approved),
                    review_total=Count('reviews',filter=approved))
          .order_by('id'))


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------
class LoginSerializer(TokenObtainPairSerializer):
  """Same JWT login as before, plus the user's profile so the UI knows their role."""
  def validate(self,attrs):
    data=super().validate(attrs)
    data['user']=UserSerializer(self.user).data
    return data


class LoginView(TokenObtainPairView):
  serializer_class=LoginSerializer


@api_view(['POST'])
@permission_classes([AllowAny])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)

    if serializer.is_valid():
        user = serializer.save()
        user_serializer = UserSerializer(user)

        return Response(
            {
                "message": "User created successfully",
                "user": user_serializer.data
            },
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# ---------------------------------------------------------------------------
# Catalogue (public)
# ---------------------------------------------------------------------------
@api_view(['GET'])
@permission_classes([AllowAny])
def get_products(request):
  return cached_response(request,lambda:_product_list(request))


def _product_list(request):
  products=public_products()
  params=request.query_params
  ids=params.get('ids')
  if ids:
    products=products.filter(id__in=[int(i) for i in ids.split(',') if i.strip().isdigit()][:100])
  q=params.get('q','').strip()
  if q:
    products=products.filter(Q(name__icontains=q)|Q(description__icontains=q)|Q(features__icontains=q))
  category=params.get('category')
  if category:
    products=products.filter(Q(category__slug__iexact=category)|Q(category__name__iexact=category))
  brand=params.get('brand')
  if brand:
    products=products.filter(Q(brand__slug__iexact=brand)|Q(brand__name__iexact=brand))
  return ProductSerializer(products,many=True,context={'request':request}).data


@api_view(['GET'])
@permission_classes([AllowAny])
def get_product(request,pk):
  def build():
    product=public_products().filter(id=pk).first()
    return ProductSerializer(product,context={'request':request}).data if product else None
  return cached_response(request,build)


@api_view(['GET'])
@permission_classes([AllowAny])
def related_products(request,pk):
  """Products from the same category (same brand first), in stock first. Used for "You may also like"."""
  def build():
    product=Product.objects.filter(id=pk,is_active=True).first()
    if product is None:
      return None
    candidates=list(public_products().filter(category=product.category).exclude(id=product.id)[:40])
    candidates.sort(key=lambda p:(p.available_stock<=0,p.brand_id!=product.brand_id,-(p.avg_rating or 0)))
    return ProductSerializer(candidates[:4],many=True,context={'request':request}).data
  return cached_response(request,build)


@api_view(['GET'])
@permission_classes([AllowAny])
def get_categories(request):
  return cached_response(request,lambda:CategorySerializer(Category.objects.filter(is_active=True),many=True,context={'request':request}).data)


@api_view(['GET'])
@permission_classes([AllowAny])
def get_brands(request):
  return cached_response(request,lambda:BrandSerializer(Brand.objects.filter(is_active=True),many=True,context={'request':request}).data)


@api_view(['GET'])
@permission_classes([AllowAny])
def health(request):
  """Used by Docker health checks. The cache may be down without the API being unhealthy."""
  from django.core.cache import cache
  from django.db import connection
  try:
    connection.ensure_connection()
    database=True
  except Exception:
    database=False
  try:
    cache.set('health:ping','1',5)
    cache_ok=cache.get('health:ping')=='1'
  except Exception:
    cache_ok=False
  return Response({'status':'ok' if database else 'error','database':database,'cache':cache_ok},status=200 if database else 503)


# ---------------------------------------------------------------------------
# Cart
# ---------------------------------------------------------------------------
def _cart_response(cart,request):
  cart=Cart.objects.prefetch_related('items__product__variants','items__variant').get(pk=cart.pk)
  return CartSerializer(cart,context={'request':request}).data


def _parse_quantity(value,default=1):
  try:
    quantity=int(default if value is None else value)
  except (TypeError,ValueError):
    raise ValueError('Quantity must be a valid whole number.')
  return quantity


def _available(product,variant):
  return variant.stock if variant else product.available_stock


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_cart(request):
  cart,created=Cart.objects.get_or_create(user=request.user)
  return Response(_cart_response(cart,request))

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_to_cart(request):
  product=Product.objects.prefetch_related('variants').filter(id=request.data.get('product_id'),is_active=True).first()
  if product is None:
    return Response({'error':'This product is not available.'},status=404)
  try:
    quantity=_parse_quantity(request.data.get('quantity'))
  except ValueError as exc:
    return Response({'error':str(exc)},status=400)
  if quantity<1:
    return Response({'error':'Quantity must be at least 1.'},status=400)

  variant=None
  variant_id=request.data.get('variant_id')
  if variant_id:
    variant=product.variants.filter(id=variant_id,is_active=True).first()
    if variant is None:
      return Response({'error':'That option is not available.'},status=400)
  elif product.has_variants:
    return Response({'error':'Please choose an option before adding to cart.'},status=400)

  cart,created=Cart.objects.get_or_create(user=request.user)
  item=CartItem.objects.filter(cart=cart,product=product,variant=variant).first()
  new_quantity=(item.quantity if item else 0)+quantity
  stock=_available(product,variant)
  if stock<=0:
    return Response({'error':f'{product.name} is out of stock.'},status=400)
  if new_quantity>min(stock,MAX_CART_QUANTITY):
    return Response({'error':f'Only {min(stock,MAX_CART_QUANTITY)} available for {product.name}.'},status=400)
  if item:
    item.quantity=new_quantity
    item.save(update_fields=['quantity'])
  else:
    CartItem.objects.create(cart=cart,product=product,variant=variant,quantity=new_quantity)
  return Response({'message':'Product added to cart',"cart":_cart_response(cart,request)})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def remove_from_cart(request):
  item_id=request.data.get('item_id')
  # scoped to the caller's own cart so nobody can delete another customer's items
  CartItem.objects.filter(id=item_id,cart__user=request.user).delete()
  return Response({'message':"Item removed from Cart"})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def update_cart_quantity(request):
    item_id = request.data.get('item_id')
    quantity = request.data.get('quantity')

    if item_id is None or quantity is None:
        return Response(
            {'error': 'Item id and quantity are required'},
            status=400
        )

    try:
        quantity = int(quantity)
    except (ValueError, TypeError):
        return Response(
            {'error': 'Quantity must be a valid integer'},
            status=400
        )

    item = CartItem.objects.select_related('product','variant').filter(id=item_id,cart__user=request.user).first()
    if item is None:
        return Response(
            {'error': 'Cart item not found'},
            status=404
        )

    if quantity < 1:
        item.delete()
        return Response(
            {'message': 'Item removed from cart'},
            status=200
        )

    stock=_available(item.product,item.variant)
    limit=min(stock,MAX_CART_QUANTITY)
    if quantity>limit:
        return Response(
            {'error': f'Only {limit} available for {item.product.name}.' if limit>0 else f'{item.product.name} is out of stock.'},
            status=400
        )

    item.quantity = quantity
    item.save(update_fields=['quantity'])
    return Response(CartItemSerializer(item,context={'request':request}).data)
