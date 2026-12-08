from django.contrib.auth.models import User
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from . import services
from .models import (
  Address, Brand, Category, Coupon, CouponUsage, Order, OrderItem, Product, ProductImage,
  ProductVariant, Review, StockMovement,
)
from .serializers import (
  OrderItemSerializer, OrderStatusHistorySerializer, ProductImageSerializer,
)


def unique_slug(model,text,instance=None):
  base=slugify(text) or 'item'
  slug,n=base,2
  qs=model.objects.all()
  if instance is not None and instance.pk:
    qs=qs.exclude(pk=instance.pk)
  while qs.filter(slug=slug).exists():
    slug=f"{base}-{n}"
    n+=1
  return slug


class SlugMixin:
  """Slug is optional in the form; it is generated from the name when omitted."""
  def validate(self,attrs):
    attrs=super().validate(attrs)
    if not attrs.get('slug') and 'name' in attrs:
      attrs['slug']=unique_slug(self.Meta.model,attrs['name'],self.instance)
    elif attrs.get('slug'):
      attrs['slug']=slugify(attrs['slug'])
    return attrs


class AdminCategorySerializer(SlugMixin,serializers.ModelSerializer):
  slug=serializers.SlugField(required=False,allow_blank=True)
  product_count=serializers.IntegerField(read_only=True)
  parent_name=serializers.CharField(source='parent.name',read_only=True,default=None)

  class Meta:
    model=Category
    fields=['id','name','slug','description','image','parent','parent_name','is_active','product_count']

  def validate_parent(self,value):
    if value and self.instance and value.pk==self.instance.pk:
      raise serializers.ValidationError('A category cannot be its own parent.')
    return value


class AdminBrandSerializer(SlugMixin,serializers.ModelSerializer):
  slug=serializers.SlugField(required=False,allow_blank=True)
  product_count=serializers.IntegerField(read_only=True)

  class Meta:
    model=Brand
    fields=['id','name','slug','description','logo','is_active','product_count']


class AdminVariantSerializer(serializers.ModelSerializer):
  class Meta:
    model=ProductVariant
    fields=['id','name','sku','price','stock','is_active']


class AdminProductSerializer(serializers.ModelSerializer):
  category_name=serializers.CharField(source='category.name',read_only=True)
  brand_name=serializers.CharField(source='brand.name',read_only=True,default=None)
  images=ProductImageSerializer(many=True,read_only=True)
  variants=AdminVariantSerializer(many=True,read_only=True)
  available_stock=serializers.IntegerField(read_only=True)
  stock_status=serializers.CharField(read_only=True)

  class Meta:
    model=Product
    fields=['id','name','description','features','price','category','category_name','brand','brand_name','image','images',
            'variants','stock','available_stock','stock_status','low_stock_threshold','is_active','created_at','updated_at']

  def validate_price(self,value):
    if value<=0:
      raise serializers.ValidationError('Price must be greater than zero.')
    return value

  def create(self,validated):
    with transaction.atomic():
      stock=validated.pop('stock',0)
      product=Product.objects.create(stock=0,**validated)
      if stock:
        services.apply_stock_change(product,None,stock,StockMovement.INITIAL,'Initial stock',user=self.context['request'].user)
      product.refresh_from_db()
      return product

  def update(self,instance,validated):
    with transaction.atomic():
      new_stock=validated.pop('stock',None)
      for field,value in validated.items():
        setattr(instance,field,value)
      instance.save()
      if new_stock is not None and new_stock!=instance.stock:
        services.apply_stock_change(instance,None,new_stock-instance.stock,StockMovement.ADJUSTMENT,
                                    'Edited on product form',user=self.context['request'].user)
      instance.refresh_from_db()
      return instance


class AdminOrderSerializer(serializers.ModelSerializer):
  items=OrderItemSerializer(many=True,read_only=True)
  history=OrderStatusHistorySerializer(many=True,read_only=True)
  customer=serializers.SerializerMethodField()
  status_display=serializers.CharField(source='get_status_display',read_only=True)
  payment_status_display=serializers.CharField(source='get_payment_status_display',read_only=True)
  item_count=serializers.SerializerMethodField()
  allowed_transitions=serializers.SerializerMethodField()

  class Meta:
    model=Order
    fields=['id','order_number','status','status_display','payment_method','payment_status','payment_status_display',
            'subtotal','shipping_charge','discount_amount','total_price','coupon_code','delivery_method_name',
            'contact_name','contact_email','contact_phone','shipping_address','shipping_city','shipping_state',
            'shipping_postal_code','shipping_country','notes','cancel_reason','created_at','updated_at',
            'customer','item_count','allowed_transitions','items','history']

  def get_customer(self,obj):
    u=obj.user
    return {'id':u.id,'username':u.username,'email':u.email} if u else None

  def get_item_count(self,obj):
    return sum(i.quantity for i in obj.items.all())

  def get_allowed_transitions(self,obj):
    return Order.TRANSITIONS.get(obj.status,[])


class AdminOrderListSerializer(AdminOrderSerializer):
  class Meta(AdminOrderSerializer.Meta):
    fields=[f for f in AdminOrderSerializer.Meta.fields if f not in ('items','history')]


class AdminCustomerSerializer(serializers.ModelSerializer):
  order_count=serializers.IntegerField(read_only=True,default=0)
  total_spent=serializers.DecimalField(max_digits=12,decimal_places=2,read_only=True,default=0)
  phone=serializers.SerializerMethodField()

  class Meta:
    model=User
    fields=['id','username','email','first_name','last_name','phone','is_active','date_joined','last_login',
            'order_count','total_spent']

  def get_phone(self,obj):
    profile=getattr(obj,'userprofile',None)
    return profile.phone if profile else ''


class AdminAddressSerializer(serializers.ModelSerializer):
  class Meta:
    model=Address
    fields=['id','label','full_name','phone','address_line','city','state','postal_code','country','is_default']


class AdminCouponSerializer(serializers.ModelSerializer):
  times_used=serializers.SerializerMethodField()
  total_discount=serializers.SerializerMethodField()
  status=serializers.SerializerMethodField()

  class Meta:
    model=Coupon
    fields=['id','code','description','discount_type','value','min_purchase','max_discount','start_date','end_date',
            'usage_limit','per_user_limit','is_active','created_at','times_used','total_discount','status']

  # The list endpoint annotates used_count / discount_total; fall back to queries for single objects.
  def get_times_used(self,obj):
    value=getattr(obj,'used_count',None)
    return value if value is not None else obj.times_used

  def get_total_discount(self,obj):
    value=getattr(obj,'discount_total',None)
    if value is None:
      from django.db.models import Sum
      value=obj.usages.filter(released=False).aggregate(t=Sum('discount_amount'))['t']
    return value or 0

  def get_status(self,obj):
    from django.utils import timezone
    now=timezone.now()
    if not obj.is_active:
      return 'inactive'
    if obj.end_date and obj.end_date<now:
      return 'expired'
    if obj.start_date and obj.start_date>now:
      return 'scheduled'
    if obj.usage_limit is not None and self.get_times_used(obj)>=obj.usage_limit:
      return 'exhausted'
    return 'active'

  def validate_code(self,value):
    value=value.strip().upper()
    if not value.replace('-','').replace('_','').isalnum():
      raise serializers.ValidationError('Use only letters, numbers, dashes and underscores.')
    qs=Coupon.objects.filter(code=value)
    if self.instance:
      qs=qs.exclude(pk=self.instance.pk)
    if qs.exists():
      raise serializers.ValidationError('A coupon with this code already exists.')
    return value

  def validate(self,data):
    def pick(name,default=None):
      return data.get(name,getattr(self.instance,name,default) if self.instance else default)
    kind,value=pick('discount_type'),pick('value')
    if kind==Coupon.PERCENTAGE and value is not None and value>100:
      raise serializers.ValidationError({'value':'A percentage discount cannot exceed 100.'})
    start,end=pick('start_date'),pick('end_date')
    if start and end and end<=start:
      raise serializers.ValidationError({'end_date':'The end date must be after the start date.'})
    if pick('min_purchase',0) is not None and pick('min_purchase',0)<0:
      raise serializers.ValidationError({'min_purchase':'Minimum purchase cannot be negative.'})
    return data


class AdminCouponUsageSerializer(serializers.ModelSerializer):
  code=serializers.CharField(source='coupon.code',read_only=True)
  username=serializers.CharField(source='user.username',read_only=True)
  order_number=serializers.CharField(source='order.order_number',read_only=True)
  order_total=serializers.DecimalField(source='order.total_price',max_digits=10,decimal_places=2,read_only=True)

  class Meta:
    model=CouponUsage
    fields=['id','code','username','order_number','order_total','discount_amount','released','created_at']


class AdminReviewSerializer(serializers.ModelSerializer):
  product_name=serializers.CharField(source='product.name',read_only=True)
  username=serializers.CharField(source='user.username',read_only=True)

  class Meta:
    model=Review
    fields=['id','product','product_name','username','rating','title','comment','is_verified_purchase',
            'status','created_at','updated_at']
    read_only_fields=fields


class StockMovementSerializer(serializers.ModelSerializer):
  product_name=serializers.CharField(source='product.name',read_only=True)
  variant_name=serializers.CharField(source='variant.name',read_only=True,default='')
  reason_display=serializers.CharField(source='get_reason_display',read_only=True)
  created_by_name=serializers.CharField(source='created_by.username',read_only=True,default='')
  order_number=serializers.CharField(source='order.order_number',read_only=True,default='')

  class Meta:
    model=StockMovement
    fields=['id','product','product_name','variant','variant_name','change','quantity_after','reason',
            'reason_display','note','order_number','created_by_name','created_at']
