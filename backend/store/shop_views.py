"""Customer-facing endpoints: account, addresses, checkout, orders, reviews."""
from django.conf import settings
from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Avg, Count, Q, Sum
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from . import services
from .cache import cached_response
from .models import Address, Cart, DeliveryMethod, Order, Product, Review, UserProfile
from .serializers import (
  AddressSerializer, ChangePasswordSerializer, DeliveryMethodSerializer, OrderListSerializer,
  OrderSerializer, ProfileUpdateSerializer, ReviewSerializer, UserSerializer,
)


def _error(message,status=400,field=None):
  body={'error':message}
  if field:
    body['field']=field
  return Response(body,status=status)


def _user_orders(user):
  return (Order.objects.filter(user=user)
          .prefetch_related('items__product','history__changed_by'))


# ---------------------------------------------------------------------------
# Account / profile
# ---------------------------------------------------------------------------
@api_view(['GET','PATCH'])
@permission_classes([IsAuthenticated])
def me(request):
  user=request.user
  if request.method=='PATCH':
    serializer=ProfileUpdateSerializer(data=request.data,context={'user':user})
    serializer.is_valid(raise_exception=True)
    data=serializer.validated_data
    with transaction.atomic():
      for field in ('first_name','last_name','email'):
        if field in data:
          setattr(user,field,data[field])
      user.save()
      if 'phone' in data:
        profile,_=UserProfile.objects.get_or_create(user=user)
        profile.phone=data['phone']
        profile.save(update_fields=['phone'])
    user=User.objects.select_related('userprofile').get(pk=user.pk)
  return Response(UserSerializer(user).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def change_password(request):
  serializer=ChangePasswordSerializer(data=request.data,context={'user':request.user})
  serializer.is_valid(raise_exception=True)
  request.user.set_password(serializer.validated_data['new_password'])
  request.user.save(update_fields=['password'])
  return Response({'message':'Your password has been changed.'})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def account_summary(request):
  orders=Order.objects.filter(user=request.user)
  live=orders.exclude(status=Order.CANCELLED)
  recent=_user_orders(request.user)[:5]
  return Response({
    'user':UserSerializer(request.user).data,
    'total_orders':orders.count(),
    'active_orders':orders.filter(status__in=[Order.PENDING,Order.CONFIRMED,Order.PROCESSING,Order.SHIPPED]).count(),
    'delivered_orders':orders.filter(status=Order.DELIVERED).count(),
    'total_spent':live.aggregate(t=Sum('total_price'))['t'] or 0,
    'address_count':Address.objects.filter(user=request.user).count(),
    'review_count':Review.objects.filter(user=request.user).count(),
    'recent_orders':OrderListSerializer(recent,many=True,context={'request':request}).data,
  })


# ---------------------------------------------------------------------------
# Addresses
# ---------------------------------------------------------------------------
def _make_default(address):
  Address.objects.filter(user=address.user).exclude(pk=address.pk).update(is_default=False)
  if not address.is_default:
    address.is_default=True
    address.save(update_fields=['is_default'])


@api_view(['GET','POST'])
@permission_classes([IsAuthenticated])
def addresses(request):
  if request.method=='POST':
    serializer=AddressSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
      first=not Address.objects.filter(user=request.user).exists()
      address=serializer.save(user=request.user,is_default=first or bool(serializer.validated_data.get('is_default')))
      if address.is_default:
        _make_default(address)
    return Response(AddressSerializer(address).data,status=201)
  return Response(AddressSerializer(Address.objects.filter(user=request.user),many=True).data)


@api_view(['GET','PATCH','DELETE'])
@permission_classes([IsAuthenticated])
def address_detail(request,pk):
  address=Address.objects.filter(pk=pk,user=request.user).first()  # only your own addresses
  if address is None:
    return _error('Address not found.',404)
  if request.method=='DELETE':
    was_default=address.is_default
    address.delete()
    if was_default:
      nxt=Address.objects.filter(user=request.user).first()
      if nxt:
        _make_default(nxt)
    return Response(status=204)
  if request.method=='PATCH':
    serializer=AddressSerializer(address,data=request.data,partial=True)
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
      address=serializer.save()
      if address.is_default:
        _make_default(address)
    return Response(AddressSerializer(address).data)
  return Response(AddressSerializer(address).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def address_set_default(request,pk):
  address=Address.objects.filter(pk=pk,user=request.user).first()
  if address is None:
    return _error('Address not found.',404)
  _make_default(address)
  return Response(AddressSerializer(Address.objects.get(pk=pk)).data)


# ---------------------------------------------------------------------------
# Checkout
# ---------------------------------------------------------------------------
def _cart_items(user):
  cart=Cart.objects.filter(user=user).first()
  return list(cart.items.select_related('product','variant')) if cart else []


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def checkout_options(request):
  def build():
    methods=DeliveryMethod.objects.filter(is_active=True)
    return {
      'delivery_methods':DeliveryMethodSerializer(methods,many=True).data,
      'payment_methods':[{'code':'COD','name':'Cash on Delivery','description':'Pay in cash when your order arrives.'}],
      'countries':['Nepal'],
    }
  return cached_response(request,build,namespace='checkout')


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def checkout_quote(request):
  """Price the current cart. Used live by checkout; the totals always come from here."""
  items=_cart_items(request.user)
  if not items:
    return _error('Your cart is empty.')
  delivery=DeliveryMethod.objects.filter(code=request.data.get('delivery_method'),is_active=True).first()
  quote=services.build_quote(request.user,items,delivery,request.data.get('coupon_code'))
  coupon=quote['coupon']
  return Response({
    'subtotal':quote['subtotal'],'discount':quote['discount'],'shipping':quote['shipping'],'total':quote['total'],
    'delivery_method':delivery.code if delivery else None,
    'coupon':{'code':coupon.code,'description':coupon.description,'discount_type':coupon.discount_type,
              'value':coupon.value} if coupon else None,
    'coupon_error':quote['coupon_error'],
    'issues':services.stock_issues(items),
    'item_count':sum(i.quantity for i in items),
  })


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------
@api_view(['GET','POST'])
@permission_classes([IsAuthenticated])
def orders(request):
  if request.method=='POST':
    return _create_order(request)
  qs=_user_orders(request.user)
  status_filter=request.query_params.get('status')
  if status_filter in dict(Order.STATUS_CHOICES):
    qs=qs.filter(status=status_filter)
  return Response(OrderListSerializer(qs,many=True,context={'request':request}).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_order(request):
  """Kept at /orders/create/ and /cart/create/ for existing clients."""
  return _create_order(request)


def _create_order(request):
  try:
    order,created=services.place_order(request.user,request.data)
  except services.CheckoutError as exc:
    return _error(exc.message,400,exc.field)
  order=_user_orders(request.user).get(pk=order.pk)
  body=OrderSerializer(order,context={'request':request}).data
  body.update({'message':'Order placed successfully' if created else 'This order was already placed.',
               'order_id':order.id,'total_amount':order.total_price})
  return Response(body,status=201 if created else 200)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def order_detail(request,number):
  order=_user_orders(request.user).filter(order_number=number).first()  # owner only
  if order is None:
    return _error('Order not found.',404)
  return Response(OrderSerializer(order,context={'request':request}).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def order_cancel(request,number):
  order=Order.objects.filter(order_number=number,user=request.user).first()
  if order is None:
    return _error('Order not found.',404)
  try:
    services.change_order_status(order.pk,Order.CANCELLED,user=request.user,
                                 note=str(request.data.get('reason') or 'Cancelled by customer').strip()[:255],
                                 as_customer=True)
  except services.CheckoutError as exc:
    return _error(exc.message)
  return Response(OrderSerializer(_user_orders(request.user).get(pk=order.pk),context={'request':request}).data)


# ---------------------------------------------------------------------------
# Reviews
# ---------------------------------------------------------------------------
def _review_summary(product):
  approved=product.reviews.filter(status=Review.APPROVED)
  agg=approved.aggregate(avg=Avg('rating'),count=Count('id'))
  distribution={str(n):0 for n in range(1,6)}
  for row in approved.values('rating').annotate(c=Count('id')):
    distribution[str(row['rating'])]=row['c']
  return {'average':round(float(agg['avg']),2) if agg['avg'] is not None else 0,
          'count':agg['count'],'distribution':distribution}


@api_view(['GET','POST'])
@permission_classes([AllowAny])
def product_reviews(request,pk):
  product=Product.objects.filter(pk=pk,is_active=True).first()
  if product is None:
    return _error('Product not found.',404)
  user=request.user if request.user.is_authenticated else None

  if request.method=='POST':
    if user is None:
      return _error('Log in to write a review.',401)
    if Review.objects.filter(product=product,user=user).exists():
      return _error('You have already reviewed this product. You can edit your review instead.')
    serializer=ReviewSerializer(data=request.data,context={'request':request})
    serializer.is_valid(raise_exception=True)
    review=serializer.save(
      product=product,user=user,is_verified_purchase=services.has_purchased(user,product),
      status=Review.APPROVED if settings.REVIEW_AUTO_APPROVE else Review.PENDING)
    return Response(ReviewSerializer(review,context={'request':request}).data,status=201)

  ordering={'highest':'-rating','lowest':'rating'}.get(request.query_params.get('sort'),'-created_at')
  page=max(int(request.query_params.get('page',1)) if request.query_params.get('page','1').isdigit() else 1,1)
  size=10
  qs=product.reviews.filter(status=Review.APPROVED).select_related('user').order_by(ordering,'-id')
  rows=list(qs[(page-1)*size:page*size+1])
  mine=Review.objects.filter(product=product,user=user).select_related('user').first() if user else None
  return Response({
    'summary':_review_summary(product),
    'results':ReviewSerializer(rows[:size],many=True,context={'request':request}).data,
    'has_more':len(rows)>size,
    'my_review':ReviewSerializer(mine,context={'request':request}).data if mine else None,
    'can_review':bool(user and not mine),
    'has_purchased':bool(user and services.has_purchased(user,product)),
  })


@api_view(['PATCH','DELETE'])
@permission_classes([IsAuthenticated])
def review_detail(request,pk):
  review=Review.objects.filter(pk=pk,user=request.user).first()  # authors only
  if review is None:
    return _error('Review not found.',404)
  if request.method=='DELETE':
    review.delete()
    return Response(status=204)
  serializer=ReviewSerializer(review,data=request.data,partial=True,context={'request':request})
  serializer.is_valid(raise_exception=True)
  # An edited review goes back through moderation (unless moderation is switched off)
  review=serializer.save(status=Review.APPROVED if settings.REVIEW_AUTO_APPROVE else Review.PENDING)
  return Response(ReviewSerializer(review,context={'request':request}).data)
