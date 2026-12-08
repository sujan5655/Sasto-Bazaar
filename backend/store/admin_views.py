"""Administrator API (/api/admin/...). Every view requires an active staff account."""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import transaction
from django.db.models import Avg, Count, DecimalField, F, IntegerField, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncDate, TruncMonth
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from . import services
from .admin_serializers import (
  AdminBrandSerializer, AdminAddressSerializer, AdminCategorySerializer, AdminCouponSerializer,
  AdminCouponUsageSerializer, AdminCustomerSerializer, AdminOrderListSerializer, AdminOrderSerializer,
  AdminProductSerializer, AdminReviewSerializer, AdminVariantSerializer, StockMovementSerializer,
)
from .models import (
  Brand, Category, Coupon, CouponUsage, Order, OrderItem, Product, ProductImage, ProductVariant,
  Review, StockMovement,
)
from .permissions import IsStoreAdmin
from .serializers import ProductImageSerializer

ZERO=Value(Decimal('0'),output_field=DecimalField(max_digits=12,decimal_places=2))


class AdminPagination(PageNumberPagination):
  page_size=10
  page_size_query_param='page_size'
  max_page_size=100


def _err(message,status=400):
  return Response({'error':message},status=status)


class AdminViewSet(viewsets.ModelViewSet):
  permission_classes=[IsStoreAdmin]
  pagination_class=AdminPagination
  parser_classes=[JSONParser,MultiPartParser,FormParser]
  ordering_fields=()
  default_ordering='-id'

  def apply_ordering(self,qs):
    param=self.request.query_params.get('ordering','')
    if param.lstrip('-') in self.ordering_fields:
      return qs.order_by(param,'-id')
    return qs.order_by(self.default_ordering,'-id') if self.default_ordering else qs


# ---------------------------------------------------------------------------
# Categories & brands
# ---------------------------------------------------------------------------
class AdminCategoryViewSet(AdminViewSet):
  serializer_class=AdminCategorySerializer
  ordering_fields=('name','id')
  default_ordering='name'

  def get_queryset(self):
    qs=Category.objects.select_related('parent').annotate(product_count=Count('products'))
    q=self.request.query_params.get('q','').strip()
    if q:
      qs=qs.filter(Q(name__icontains=q)|Q(slug__icontains=q))
    return self.apply_ordering(qs)

  def list(self,request,*args,**kwargs):
    if request.query_params.get('all'):  # un-paginated, for dropdowns
      return Response(self.get_serializer(self.get_queryset(),many=True).data)
    return super().list(request,*args,**kwargs)

  def destroy(self,request,*args,**kwargs):
    category=self.get_object()
    count=category.products.count()
    if count:
      # Product.category cascades, so deleting here would silently delete products.
      return _err(f'This category still has {count} product{"s" if count!=1 else ""}. Move or delete them first.')
    return super().destroy(request,*args,**kwargs)


class AdminBrandViewSet(AdminViewSet):
  serializer_class=AdminBrandSerializer
  ordering_fields=('name','id')
  default_ordering='name'

  def get_queryset(self):
    qs=Brand.objects.annotate(product_count=Count('products'))
    q=self.request.query_params.get('q','').strip()
    if q:
      qs=qs.filter(Q(name__icontains=q)|Q(slug__icontains=q))
    return self.apply_ordering(qs)

  def list(self,request,*args,**kwargs):
    if request.query_params.get('all'):
      return Response(self.get_serializer(self.get_queryset(),many=True).data)
    return super().list(request,*args,**kwargs)


# ---------------------------------------------------------------------------
# Products (+ gallery images, variants)
# ---------------------------------------------------------------------------
def stock_filter(qs,value):
  """Filter a product queryset by stock state (computed because variants can own the stock)."""
  if value not in ('low','out','in'):
    return qs
  ids=[p.id for p in qs.prefetch_related('variants') if
       {'low':'low_stock','out':'out_of_stock','in':'in_stock'}[value]==p.stock_status]
  return qs.filter(id__in=ids)


class AdminProductViewSet(AdminViewSet):
  serializer_class=AdminProductSerializer
  ordering_fields=('name','price','created_at','id','stock')
  default_ordering='-id'

  def get_queryset(self):
    qs=Product.objects.select_related('category','brand').prefetch_related('images','variants')
    p=self.request.query_params
    q=p.get('q','').strip()
    if q:
      qs=qs.filter(Q(name__icontains=q)|Q(description__icontains=q))
    if p.get('category'):
      qs=qs.filter(category_id=p['category'])
    if p.get('brand'):
      qs=qs.filter(brand_id=p['brand'])
    if p.get('status') in ('active','inactive'):
      qs=qs.filter(is_active=p['status']=='active')
    qs=stock_filter(qs,p.get('stock'))
    return self.apply_ordering(qs)

  def perform_destroy(self,instance):
    instance.delete()  # order history keeps its own snapshot (OrderItem.product is SET_NULL)

  @action(detail=True,methods=['post'])
  def toggle(self,request,pk=None):
    product=self.get_object()
    product.is_active=not product.is_active
    product.save(update_fields=['is_active','updated_at'])
    return Response(self.get_serializer(product).data)

  @action(detail=True,methods=['post'],url_path='images')
  def add_images(self,request,pk=None):
    product=self.get_object()
    files=request.FILES.getlist('images')
    if not files:
      return _err('Choose at least one image to upload.')
    for f in files:
      if not (f.content_type or '').startswith('image/'):
        return _err(f'{f.name} is not an image.')
      if f.size>5*1024*1024:
        return _err(f'{f.name} is larger than 5 MB.')
    start=product.images.count()
    created=[ProductImage.objects.create(product=product,image=f,sort_order=start+i) for i,f in enumerate(files)]
    if not product.image:  # first upload becomes the cover shown in listings
      product.image=created[0].image.name
      product.save(update_fields=['image','updated_at'])
    return Response(self.get_serializer(Product.objects.get(pk=product.pk)).data,status=201)

  @action(detail=True,methods=['delete'],url_path=r'images/(?P<image_id>\d+)')
  def delete_image(self,request,pk=None,image_id=None):
    product=self.get_object()
    image=product.images.filter(pk=image_id).first()
    if image is None:
      return _err('Image not found.',404)
    if product.image and product.image.name==image.image.name:
      product.image=None
      product.save(update_fields=['image','updated_at'])
    image.delete()
    return Response(self.get_serializer(Product.objects.get(pk=product.pk)).data)

  @action(detail=True,methods=['post'],url_path=r'images/(?P<image_id>\d+)/cover')
  def set_cover(self,request,pk=None,image_id=None):
    product=self.get_object()
    image=product.images.filter(pk=image_id).first()
    if image is None:
      return _err('Image not found.',404)
    product.image=image.image.name
    product.save(update_fields=['image','updated_at'])
    return Response(self.get_serializer(Product.objects.get(pk=product.pk)).data)

  @action(detail=True,methods=['get','post'],url_path='variants')
  def variants(self,request,pk=None):
    product=self.get_object()
    if request.method=='GET':
      return Response(AdminVariantSerializer(product.variants.all(),many=True).data)
    serializer=AdminVariantSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    if product.variants.filter(name__iexact=serializer.validated_data['name']).exists():
      return _err('This product already has an option with that name.')
    with transaction.atomic():
      stock=serializer.validated_data.pop('stock',0)
      variant=ProductVariant.objects.create(product=product,stock=0,**serializer.validated_data)
      if stock:
        services.apply_stock_change(product,variant,stock,StockMovement.INITIAL,'Initial stock',user=request.user)
    return Response(AdminVariantSerializer(ProductVariant.objects.get(pk=variant.pk)).data,status=201)

  @action(detail=True,methods=['patch','delete'],url_path=r'variants/(?P<variant_id>\d+)')
  def variant_detail(self,request,pk=None,variant_id=None):
    product=self.get_object()
    variant=product.variants.filter(pk=variant_id).first()
    if variant is None:
      return _err('Option not found.',404)
    if request.method=='DELETE':
      variant.delete()
      return Response(status=204)
    serializer=AdminVariantSerializer(variant,data=request.data,partial=True)
    serializer.is_valid(raise_exception=True)
    data=serializer.validated_data
    with transaction.atomic():
      new_stock=data.pop('stock',None)
      for k,v in data.items():
        setattr(variant,k,v)
      variant.save()
      if new_stock is not None and new_stock!=variant.stock:
        services.apply_stock_change(product,variant,new_stock-variant.stock,StockMovement.ADJUSTMENT,
                                    'Edited on product form',user=request.user)
    return Response(AdminVariantSerializer(ProductVariant.objects.get(pk=variant.pk)).data)


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------
class AdminOrderViewSet(viewsets.ReadOnlyModelViewSet):
  permission_classes=[IsStoreAdmin]
  pagination_class=AdminPagination
  lookup_field='order_number'

  def get_serializer_class(self):
    return AdminOrderSerializer if self.action in ('retrieve','update_status') else AdminOrderListSerializer

  def get_queryset(self):
    qs=Order.objects.select_related('user').prefetch_related('items__product','history__changed_by')
    p=self.request.query_params
    q=p.get('q','').strip()
    if q:
      qs=qs.filter(Q(order_number__icontains=q)|Q(contact_name__icontains=q)|Q(contact_email__icontains=q)
                   |Q(contact_phone__icontains=q)|Q(user__username__icontains=q))
    if p.get('status') in dict(Order.STATUS_CHOICES):
      qs=qs.filter(status=p['status'])
    if p.get('payment_status') in dict(Order.PAYMENT_STATUS_CHOICES):
      qs=qs.filter(payment_status=p['payment_status'])
    if p.get('date_from'):
      qs=qs.filter(created_at__date__gte=p['date_from'])
    if p.get('date_to'):
      qs=qs.filter(created_at__date__lte=p['date_to'])
    if p.get('customer'):
      qs=qs.filter(user_id=p['customer'])
    order={'total':'total_price','-total':'-total_price','oldest':'created_at'}.get(p.get('ordering'),'-created_at')
    return qs.order_by(order,'-id')

  @action(detail=True,methods=['post'],url_path='status')
  def update_status(self,request,order_number=None):
    order=self.get_object()
    new_status=request.data.get('status')
    if new_status not in dict(Order.STATUS_CHOICES):
      return _err('Choose a valid status.')
    try:
      services.change_order_status(order.pk,new_status,user=request.user,note=str(request.data.get('note') or '').strip()[:255])
    except services.CheckoutError as exc:
      return _err(exc.message)
    return Response(AdminOrderSerializer(self.get_queryset().get(pk=order.pk),context={'request':request}).data)


# ---------------------------------------------------------------------------
# Customers
# ---------------------------------------------------------------------------
class AdminCustomerViewSet(viewsets.ReadOnlyModelViewSet):
  permission_classes=[IsStoreAdmin]
  pagination_class=AdminPagination
  serializer_class=AdminCustomerSerializer

  def get_queryset(self):
    live=Q(order__status__in=[s for s,_ in Order.STATUS_CHOICES if s!=Order.CANCELLED])
    qs=(User.objects.filter(is_staff=False).select_related('userprofile')
        .annotate(order_count=Count('order',distinct=True),
                  total_spent=Coalesce(Sum('order__total_price',filter=live),ZERO)))
    p=self.request.query_params
    q=p.get('q','').strip()
    if q:
      qs=qs.filter(Q(username__icontains=q)|Q(email__icontains=q)|Q(first_name__icontains=q)|Q(last_name__icontains=q))
    if p.get('status') in ('active','inactive'):
      qs=qs.filter(is_active=p['status']=='active')
    order={'spent':'-total_spent','orders':'-order_count','name':'username','oldest':'date_joined'}.get(p.get('ordering'),'-date_joined')
    return qs.order_by(order,'-id')

  def retrieve(self,request,*args,**kwargs):
    user=self.get_object()
    orders=Order.objects.filter(user=user).prefetch_related('items')[:50]
    return Response({
      **AdminCustomerSerializer(user).data,
      'addresses':AdminAddressSerializer(user.addresses.all(),many=True).data,
      'orders':AdminOrderListSerializer(orders,many=True).data,
      'review_count':user.reviews.count(),
    })

  @action(detail=True,methods=['post'])
  def toggle(self,request,pk=None):
    user=self.get_object()
    if user.pk==request.user.pk or user.is_staff or user.is_superuser:
      return _err('Administrator accounts cannot be changed from here.',403)
    user.is_active=not user.is_active
    user.save(update_fields=['is_active'])
    return Response(AdminCustomerSerializer(self.get_queryset().get(pk=user.pk)).data)


# ---------------------------------------------------------------------------
# Inventory
# ---------------------------------------------------------------------------
@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def inventory_list(request):
  p=request.query_params
  qs=Product.objects.select_related('category').prefetch_related('variants')
  q=p.get('q','').strip()
  if q:
    qs=qs.filter(Q(name__icontains=q)|Q(variants__sku__icontains=q)).distinct()
  if p.get('category'):
    qs=qs.filter(category_id=p['category'])
  rows=[]
  for product in qs.order_by('name'):
    state=product.stock_status
    if p.get('stock') in ('low','out','in') and {'low':'low_stock','out':'out_of_stock','in':'in_stock'}[p['stock']]!=state:
      continue
    rows.append({
      'id':product.id,'name':product.name,'category_name':product.category.name,'image':product.image.url if product.image else None,
      'price':product.price,'is_active':product.is_active,'low_stock_threshold':product.low_stock_threshold,
      'available_stock':product.available_stock,'stock_status':state,
      'stock_value':product.price*product.available_stock,
      'variants':AdminVariantSerializer(product.active_variants,many=True).data,
    })
  paginator=AdminPagination()
  page=paginator.paginate_queryset(rows,request)
  return paginator.get_paginated_response(page)


@api_view(['POST'])
@permission_classes([IsStoreAdmin])
def inventory_adjust(request,pk):
  product=Product.objects.filter(pk=pk).first()
  if product is None:
    return _err('Product not found.',404)
  variant=None
  if request.data.get('variant_id'):
    variant=product.variants.filter(pk=request.data['variant_id']).first()
    if variant is None:
      return _err('Option not found.',404)
  elif product.has_variants:
    return _err('This product has options. Adjust the stock of a specific option.')
  try:
    current=variant.stock if variant else product.stock
    if request.data.get('set_to') not in (None,''):
      delta=int(request.data['set_to'])-current
    else:
      delta=int(request.data.get('change'))
  except (TypeError,ValueError):
    return _err('Enter a whole number.')
  if request.data.get('set_to') not in (None,'') and int(request.data['set_to'])<0:
    return _err('Stock cannot be negative.')
  if delta==0:
    return _err('That is already the current stock level.')
  reason=StockMovement.RESTOCK if delta>0 and request.data.get('reason')=='restock' else StockMovement.ADJUSTMENT
  try:
    with transaction.atomic():
      after=services.apply_stock_change(product,variant,delta,reason,str(request.data.get('note') or '').strip()[:255],user=request.user)
  except services.CheckoutError:
    return _err('That would take stock below zero.')
  return Response({'product':product.id,'variant':variant.id if variant else None,'change':delta,'quantity_after':after})


@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def inventory_movements(request):
  qs=StockMovement.objects.select_related('product','variant','created_by','order')
  p=request.query_params
  if p.get('product'):
    qs=qs.filter(product_id=p['product'])
  if p.get('reason') in dict(StockMovement.REASON_CHOICES):
    qs=qs.filter(reason=p['reason'])
  paginator=AdminPagination()
  page=paginator.paginate_queryset(qs,request)
  return paginator.get_paginated_response(StockMovementSerializer(page,many=True).data)


@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def inventory_report(request):
  products=list(Product.objects.select_related('category').prefetch_related('variants'))
  by_category={}
  counts={'in_stock':0,'low_stock':0,'out_of_stock':0}
  total_units=0
  total_value=Decimal('0')
  for product in products:
    state=product.stock_status
    counts[state]+=1
    units=product.available_stock
    total_units+=units
    value=product.price*units
    total_value+=value
    row=by_category.setdefault(product.category.name,{'category':product.category.name,'products':0,'units':0,'value':Decimal('0')})
    row['products']+=1
    row['units']+=units
    row['value']+=value
  since=timezone.now()-timedelta(days=30)
  moves=StockMovement.objects.filter(created_at__gte=since)
  sold=-(moves.filter(reason=StockMovement.ORDER).aggregate(t=Sum('change'))['t'] or 0)
  return Response({
    'total_products':len(products),'total_units':total_units,'stock_value':total_value,**counts,
    'units_sold_30d':sold,
    'by_category':sorted(by_category.values(),key=lambda r:-r['value']),
    'attention':[{'id':p.id,'name':p.name,'available_stock':p.available_stock,'stock_status':p.stock_status,
                  'low_stock_threshold':p.low_stock_threshold}
                 for p in sorted(products,key=lambda x:x.available_stock) if p.stock_status!='in_stock'][:20],
  })


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------
class AdminCouponViewSet(AdminViewSet):
  serializer_class=AdminCouponSerializer
  ordering_fields=('code','created_at','end_date','id')
  default_ordering='-created_at'

  def get_queryset(self):
    qs=Coupon.objects.annotate(
      used_count=Count('usages',filter=Q(usages__released=False)),
      discount_total=Coalesce(Sum('usages__discount_amount',filter=Q(usages__released=False)),ZERO))
    p=self.request.query_params
    q=p.get('q','').strip()
    if q:
      qs=qs.filter(Q(code__icontains=q)|Q(description__icontains=q))
    if p.get('status')=='active':
      now=timezone.now()
      qs=qs.filter(is_active=True).filter(Q(end_date__isnull=True)|Q(end_date__gte=now)).filter(Q(start_date__isnull=True)|Q(start_date__lte=now))
    elif p.get('status')=='inactive':
      qs=qs.filter(is_active=False)
    elif p.get('status')=='expired':
      qs=qs.filter(end_date__lt=timezone.now())
    return self.apply_ordering(qs)

  @action(detail=True,methods=['post'])
  def toggle(self,request,pk=None):
    coupon=self.get_object()
    coupon.is_active=not coupon.is_active
    coupon.save(update_fields=['is_active'])
    return Response(self.get_serializer(self.get_queryset().get(pk=coupon.pk)).data)

  @action(detail=False,methods=['get'])
  def usages(self,request):
    qs=CouponUsage.objects.select_related('coupon','user','order')
    if request.query_params.get('coupon'):
      qs=qs.filter(coupon_id=request.query_params['coupon'])
    qs=qs.order_by('-created_at','-id')
    paginator=AdminPagination()
    page=paginator.paginate_queryset(qs,request)
    return paginator.get_paginated_response(AdminCouponUsageSerializer(page,many=True).data)

  @action(detail=False,methods=['get'])
  def performance(self,request):
    live=CouponUsage.objects.filter(released=False)
    totals=live.aggregate(discount=Coalesce(Sum('discount_amount'),ZERO),redemptions=Count('id'),
                          order_value=Coalesce(Sum('order__total_price'),ZERO))
    top=(Coupon.objects.annotate(used=Count('usages',filter=Q(usages__released=False)),
                                 given=Coalesce(Sum('usages__discount_amount',filter=Q(usages__released=False)),ZERO))
         .filter(used__gt=0).order_by('-given')[:5])
    now=timezone.now()
    return Response({
      'total_coupons':Coupon.objects.count(),
      'active_coupons':Coupon.objects.filter(is_active=True).filter(Q(end_date__isnull=True)|Q(end_date__gte=now)).count(),
      'redemptions':totals['redemptions'],'total_discount':totals['discount'],'order_value':totals['order_value'],
      'top':[{'id':c.id,'code':c.code,'redemptions':c.used,'discount_given':c.given} for c in top],
    })


# ---------------------------------------------------------------------------
# Reviews
# ---------------------------------------------------------------------------
class AdminReviewViewSet(mixins.DestroyModelMixin,viewsets.ReadOnlyModelViewSet):
  permission_classes=[IsStoreAdmin]
  pagination_class=AdminPagination
  serializer_class=AdminReviewSerializer

  def get_queryset(self):
    qs=Review.objects.select_related('product','user')
    p=self.request.query_params
    if p.get('product'):
      qs=qs.filter(product_id=p['product'])
    if p.get('rating','').isdigit():
      qs=qs.filter(rating=int(p['rating']))
    if p.get('status') in dict(Review.STATUS_CHOICES):
      qs=qs.filter(status=p['status'])
    q=p.get('q','').strip()
    if q:
      qs=qs.filter(Q(comment__icontains=q)|Q(title__icontains=q)|Q(user__username__icontains=q)|Q(product__name__icontains=q))
    return qs.order_by('-created_at','-id')

  def _set(self,request,pk,status):
    review=self.get_object()
    review.status=status
    review.save(update_fields=['status','updated_at'])
    return Response(self.get_serializer(review).data)

  @action(detail=True,methods=['post'])
  def approve(self,request,pk=None):
    return self._set(request,pk,Review.APPROVED)

  @action(detail=True,methods=['post'])
  def reject(self,request,pk=None):
    return self._set(request,pk,Review.REJECTED)


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------
def _pct_change(current,previous):
  current,previous=float(current),float(previous)
  if previous==0:
    return None if current==0 else 100.0
  return round((current-previous)/previous*100,1)


@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def dashboard(request):
  """Heavy aggregates, cached briefly so repeated refreshes do not hit the database every time."""
  key='admin:dashboard'
  data=cache.get(key)
  hit=data is not None
  if not hit:
    data=_dashboard_data()
    if settings.ADMIN_STATS_CACHE_TTL>0:
      cache.set(key,data,settings.ADMIN_STATS_CACHE_TTL)
  response=Response(data)
  response['X-Cache']='HIT' if hit else 'MISS'
  return response


def _dashboard_data():
  now=timezone.now()
  live=Order.objects.exclude(status=Order.CANCELLED)

  def revenue(qs):
    return qs.aggregate(t=Coalesce(Sum('total_price'),ZERO))['t']

  last30=live.filter(created_at__gte=now-timedelta(days=30))
  prev30=live.filter(created_at__gte=now-timedelta(days=60),created_at__lt=now-timedelta(days=30))

  # daily series for the last 30 days (zero filled)
  daily={r['d']:r for r in last30.annotate(d=TruncDate('created_at')).values('d')
         .annotate(revenue=Sum('total_price'),orders=Count('id'))}
  sales_chart=[]
  for i in range(29,-1,-1):
    day=(now-timedelta(days=i)).date()
    row=daily.get(day)
    sales_chart.append({'date':day.isoformat(),'revenue':row['revenue'] if row else 0,'orders':row['orders'] if row else 0})

  # monthly revenue for the last 12 months (zero filled)
  first=(now.replace(day=1,hour=0,minute=0,second=0,microsecond=0))
  months=[]
  y,m=first.year,first.month
  for _ in range(12):
    months.append((y,m))
    m-=1
    if m==0:
      y,m=y-1,12
  months.reverse()
  by_month={(r['m'].year,r['m'].month):r for r in
            live.filter(created_at__gte=first.replace(year=months[0][0],month=months[0][1]))
            .annotate(m=TruncMonth('created_at')).values('m').annotate(revenue=Sum('total_price'),orders=Count('id'))}
  monthly=[{'month':f'{y}-{m:02d}','revenue':by_month[(y,m)]['revenue'] if (y,m) in by_month else 0,
            'orders':by_month[(y,m)]['orders'] if (y,m) in by_month else 0} for y,m in months]

  best=(OrderItem.objects.exclude(order__status=Order.CANCELLED).filter(product__isnull=False)
        .values('product_id','product_name').annotate(units=Sum('quantity'),revenue=Sum(F('price')*F('quantity')))
        .order_by('-units')[:5])

  products=list(Product.objects.prefetch_related('variants'))
  low_stock=sorted([p for p in products if p.stock_status!='in_stock'],key=lambda p:p.available_stock)

  recent=Order.objects.select_related('user').prefetch_related('items').order_by('-created_at','-id')[:8]
  breakdown={s:0 for s,_ in Order.STATUS_CHOICES}
  for row in Order.objects.values('status').annotate(c=Count('id')):
    breakdown[row['status']]=row['c']

  return {
    'total_revenue':revenue(live),
    'collected_revenue':revenue(Order.objects.filter(payment_status=Order.PAY_PAID)),
    'total_orders':Order.objects.count(),
    'total_customers':User.objects.filter(is_staff=False).count(),
    'total_products':len(products),
    'active_products':sum(1 for p in products if p.is_active),
    'pending_orders':Order.objects.filter(status=Order.PENDING).count(),
    'low_stock_count':len(low_stock),
    'revenue_30d':revenue(last30),'revenue_change_pct':_pct_change(revenue(last30),revenue(prev30)),
    'orders_30d':last30.count(),'orders_change_pct':_pct_change(last30.count(),prev30.count()),
    'average_order_value':live.aggregate(a=Avg('total_price'))['a'] or 0,
    'pending_reviews':Review.objects.filter(status=Review.PENDING).count(),
    'status_breakdown':breakdown,
    'sales_chart':sales_chart,'monthly_revenue':monthly,
    'best_sellers':list(best),
    'low_stock':[{'id':p.id,'name':p.name,'available_stock':p.available_stock,'stock_status':p.stock_status,
                  'low_stock_threshold':p.low_stock_threshold} for p in low_stock[:8]],
    'recent_orders':AdminOrderListSerializer(recent,many=True).data,
  }
