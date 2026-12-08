"""Business logic for pricing, coupons, stock and orders.

Everything that touches money or inventory lives here so the views stay thin and
the rules are enforced in exactly one place (always on the server, never trusted
from the client).
"""
import re
import secrets
from decimal import Decimal, ROUND_HALF_UP

from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .cache import bump_catalog_after_commit

from .models import (
  Address, Cart, Coupon, CouponUsage, DeliveryMethod, Order, OrderItem,
  OrderStatusHistory, Product, ProductVariant, Review, StockMovement,
)

TWO_PLACES=Decimal('0.01')
ORDER_NUMBER_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
PHONE_RE=re.compile(r'^\+?\d{7,15}$')
POSTAL_RE=re.compile(r'^[A-Za-z0-9][A-Za-z0-9 \-]{1,12}$')


def money(value):
  return Decimal(value).quantize(TWO_PLACES,rounding=ROUND_HALF_UP)


def fmt_money(value):
  return f"Rs. {money(value):,.2f}"


class CheckoutError(Exception):
  """A user-correctable problem; the message is safe to show to the customer."""
  def __init__(self,message,field=None):
    super().__init__(message)
    self.message=message
    self.field=field


class CouponError(CheckoutError):
  pass


# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------
def clean_phone(value):
  phone=re.sub(r'[\s\-()]','',str(value or ''))
  if not PHONE_RE.match(phone):
    raise CheckoutError('Enter a valid phone number (7-15 digits).','phone')
  return phone


def clean_contact(data):
  data=data or {}
  name=str(data.get('full_name') or '').strip()
  email=str(data.get('email') or '').strip()
  if len(name)<2:
    raise CheckoutError('Enter your full name.','full_name')
  if not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]+$',email):
    raise CheckoutError('Enter a valid email address.','email')
  return {'full_name':name[:120],'email':email,'phone':clean_phone(data.get('phone'))}


def clean_address(data):
  data=data or {}
  out={}
  for field,label,max_len in (('address_line','street address',255),('city','city',100),
                              ('state','state / province',100),('country','country',100)):
    value=str(data.get(field) or '').strip()
    if not value:
      raise CheckoutError(f'Enter your {label}.',field)
    out[field]=value[:max_len]
  postal=str(data.get('postal_code') or '').strip()
  if not POSTAL_RE.match(postal):
    raise CheckoutError('Enter a valid postal code.','postal_code')
  out['postal_code']=postal
  return out


# ---------------------------------------------------------------------------
# Stock
# ---------------------------------------------------------------------------
def apply_stock_change(product,variant,delta,reason,note='',order=None,user=None):
  """Atomically change stock by `delta` and write a StockMovement. Never goes below zero.

  The UPDATE ... WHERE stock >= n guard makes the check-and-decrement a single
  database operation, so concurrent buyers cannot oversell.
  """
  target_model=ProductVariant if variant else Product
  pk=variant.pk if variant else product.pk
  qs=target_model.objects.filter(pk=pk)
  if delta<0:
    updated=qs.filter(stock__gte=-delta).update(stock=F('stock')+delta)
    if not updated:
      name=f"{product.name} ({variant.name})" if variant else product.name
      raise CheckoutError(f'Not enough stock for {name}.')
  else:
    qs.update(stock=F('stock')+delta)
  after=target_model.objects.values_list('stock',flat=True).get(pk=pk)
  bump_catalog_after_commit()  # stock shown in cached product lists changed (queryset updates fire no signals)
  StockMovement.objects.create(product=product,variant=variant,change=delta,quantity_after=after,
                               reason=reason,note=note,order=order,created_by=user)
  return after


def stock_issues(items):
  """Return human readable problems for cart items that can't be fulfilled."""
  issues=[]
  for item in items:
    product,variant=item.product,item.variant
    label=f"{product.name} ({variant.name})" if variant else product.name
    if not product.is_active or (variant and not variant.is_active):
      issues.append({'item_id':item.id,'message':f'{label} is no longer available.'})
      continue
    if not variant and product.has_variants:
      issues.append({'item_id':item.id,'message':f'Please choose an option for {product.name}.'})
      continue
    available=variant.stock if variant else product.stock
    if available<=0:
      issues.append({'item_id':item.id,'message':f'{label} is out of stock.'})
    elif item.quantity>available:
      issues.append({'item_id':item.id,'message':f'Only {available} of {label} left in stock.'})
  return issues


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------
def validate_coupon(code,user,subtotal,lock=False):
  """Return (coupon, discount). Raises CouponError with a customer-friendly message."""
  code=str(code or '').strip().upper()
  if not code:
    raise CouponError('Enter a coupon code.')
  qs=Coupon.objects.select_for_update() if lock else Coupon.objects
  coupon=qs.filter(code=code).first()
  if coupon is None:
    raise CouponError('This coupon code is not valid.')
  now=timezone.now()
  if not coupon.is_active:
    raise CouponError('This coupon is no longer active.')
  if coupon.start_date and coupon.start_date>now:
    raise CouponError(f'This coupon is not active yet. It starts on {coupon.start_date:%d %b %Y}.')
  if coupon.end_date and coupon.end_date<now:
    raise CouponError('This coupon has expired.')
  active_usages=coupon.usages.filter(released=False)
  if coupon.usage_limit is not None and active_usages.count()>=coupon.usage_limit:
    raise CouponError('This coupon has reached its usage limit.')
  if coupon.per_user_limit is not None and active_usages.filter(user=user).count()>=coupon.per_user_limit:
    raise CouponError('You have already used this coupon the maximum number of times.')
  if subtotal<coupon.min_purchase:
    raise CouponError(f'Add {fmt_money(coupon.min_purchase-subtotal)} more to use this coupon '
                      f'(minimum purchase {fmt_money(coupon.min_purchase)}).')
  if coupon.discount_type==Coupon.PERCENTAGE:
    discount=subtotal*coupon.value/Decimal('100')
    if coupon.max_discount is not None:
      discount=min(discount,coupon.max_discount)
  else:
    discount=coupon.value
  discount=money(min(discount,subtotal))
  return coupon,discount


# ---------------------------------------------------------------------------
# Quote (totals) – the single source of truth for "what does this cost"
# ---------------------------------------------------------------------------
def build_quote(user,items,delivery_method=None,coupon_code=None,lock_coupon=False):
  subtotal=money(sum((i.unit_price*i.quantity for i in items),Decimal('0')))
  coupon,discount=None,Decimal('0.00')
  coupon_error=None
  if coupon_code:
    try:
      coupon,discount=validate_coupon(coupon_code,user,subtotal,lock=lock_coupon)
    except CouponError as exc:
      if lock_coupon:
        raise
      coupon_error=exc.message
  discounted=subtotal-discount
  shipping=money(delivery_method.charge_for(discounted)) if delivery_method else Decimal('0.00')
  total=money(discounted+shipping)
  return {
    'subtotal':subtotal,'discount':discount,'shipping':shipping,'total':total,
    'coupon':coupon,'coupon_error':coupon_error,
  }


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------
def generate_order_number():
  for _ in range(10):
    number=f"MC-{timezone.now():%Y%m%d}-{''.join(secrets.choice(ORDER_NUMBER_ALPHABET) for _ in range(6))}"
    if not Order.objects.filter(order_number=number).exists():
      return number
  raise CheckoutError('Could not generate an order number. Please try again.')


def _record_status(order,status,note='',user=None):
  OrderStatusHistory.objects.create(order=order,status=status,note=note,changed_by=user)


def place_order(user,data):
  """Create an order from the user's cart. Returns (order, created).

  Runs in one transaction: stock check + decrement, coupon redemption, order,
  items, history and cart clearing either all happen or none do. A client
  supplied idempotency key makes retries / double-clicks return the same order.
  """
  data=data or {}
  key=str(data.get('idempotency_key') or '').strip()[:64] or None
  if key:
    existing=Order.objects.filter(idempotency_key=key,user=user).first()
    if existing:
      return existing,False
    if Order.objects.filter(idempotency_key=key).exists():
      raise CheckoutError('Invalid request key.')

  payment_method=str(data.get('payment_method') or 'COD').upper()
  if payment_method!='COD':
    raise CheckoutError('Cash on Delivery is the only payment method available right now.','payment_method')

  contact=clean_contact(data.get('contact'))
  address_id=data.get('address_id')
  address_data=None
  if address_id:
    saved=Address.objects.filter(pk=address_id,user=user).first()  # ownership enforced here
    if saved is None:
      raise CheckoutError('The selected address could not be found.','address_id')
    address_data={'address_line':saved.address_line,'city':saved.city,'state':saved.state,
                  'postal_code':saved.postal_code,'country':saved.country}
  else:
    address_data=clean_address(data.get('address'))

  try:
    with transaction.atomic():
      cart=Cart.objects.filter(user=user).first()
      items=list(cart.items.select_related('product','variant')) if cart else []
      if not items:
        raise CheckoutError('Your cart is empty. Add something before checking out.')
      issues=stock_issues(items)
      if issues:
        raise CheckoutError(issues[0]['message'])

      delivery=DeliveryMethod.objects.filter(code=data.get('delivery_method'),is_active=True).first()
      if delivery is None:
        raise CheckoutError('Choose a delivery method.','delivery_method')

      quote=build_quote(user,items,delivery,data.get('coupon_code'),lock_coupon=True)
      coupon=quote['coupon']

      order=Order.objects.create(
        user=user,order_number=generate_order_number(),idempotency_key=key,
        status=Order.PENDING,payment_method='COD',payment_status=Order.PAY_PENDING,
        subtotal=quote['subtotal'],discount_amount=quote['discount'],
        shipping_charge=quote['shipping'],total_price=quote['total'],
        coupon=coupon,coupon_code=coupon.code if coupon else '',
        delivery_method=delivery,delivery_method_name=delivery.name,
        contact_name=contact['full_name'],contact_email=contact['email'],contact_phone=contact['phone'],
        shipping_address=address_data['address_line'],shipping_city=address_data['city'],
        shipping_state=address_data['state'],shipping_postal_code=address_data['postal_code'],
        shipping_country=address_data['country'],
        notes=str(data.get('notes') or '').strip()[:500],
      )

      for item in items:
        product,variant=item.product,item.variant
        OrderItem.objects.create(
          order=order,product=product,variant=variant,quantity=item.quantity,price=item.unit_price,
          product_name=product.name,variant_name=variant.name if variant else '',
          product_image=product.image.name if product.image else '',
        )
        apply_stock_change(product,variant,-item.quantity,StockMovement.ORDER,
                           note=f'Order {order.order_number}',order=order,user=user)

      if coupon:
        CouponUsage.objects.create(coupon=coupon,user=user,order=order,discount_amount=quote['discount'])

      if data.get('save_address') and not address_id:
        Address.objects.create(
          user=user,label=str(data.get('address',{}).get('label') or '')[:50],
          full_name=contact['full_name'],phone=contact['phone'],email=contact['email'],
          is_default=not Address.objects.filter(user=user).exists(),**address_data)

      _record_status(order,Order.PENDING,'Order placed',user)
      cart.items.all().delete()
      return order,True
  except IntegrityError:
    # Lost a race on the unique idempotency key: the other request created the order.
    if key:
      existing=Order.objects.filter(idempotency_key=key,user=user).first()
      if existing:
        return existing,False
    raise


def change_order_status(order_id,new_status,user=None,note='',as_customer=False):
  """Move an order to `new_status`, applying the side effects (restock, payment, coupon)."""
  with transaction.atomic():
    qs=Order.objects.select_for_update().prefetch_related('items')
    order=qs.get(pk=order_id)
    if as_customer:
      if new_status!=Order.CANCELLED or not order.can_customer_cancel:
        raise CheckoutError('This order can no longer be cancelled. Please contact support.')
    elif new_status not in Order.TRANSITIONS.get(order.status,[]):
      raise CheckoutError(f'An order that is {order.get_status_display().lower()} cannot be moved to {new_status}.')

    order.status=new_status
    update=['status','updated_at']
    if new_status==Order.CANCELLED:
      order.cancel_reason=(note or '')[:255]
      order.payment_status=Order.PAY_CANCELLED
      update+=['cancel_reason','payment_status']
      for item in order.items.all():
        if item.product_id:
          apply_stock_change(item.product,item.variant,item.quantity,StockMovement.CANCEL,
                             note=f'Order {order.order_number} cancelled',order=order,user=user)
      CouponUsage.objects.filter(order=order,released=False).update(released=True)
    elif new_status==Order.DELIVERED:
      order.payment_status=Order.PAY_PAID  # cash collected on delivery
      update.append('payment_status')
    order.save(update_fields=update)
    _record_status(order,new_status,note,user)

    if new_status==Order.DELIVERED and order.user_id:
      product_ids=[i.product_id for i in order.items.all() if i.product_id]
      Review.objects.filter(user_id=order.user_id,product_id__in=product_ids).update(is_verified_purchase=True)
    return order


def has_purchased(user,product):
  """True when the user has a delivered order containing this product (verified purchase)."""
  return OrderItem.objects.filter(order__user=user,order__status=Order.DELIVERED,product=product).exists()
