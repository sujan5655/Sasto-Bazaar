from django.contrib.auth.models import User
from rest_framework import serializers

from . import services
from .models import (
  Address, Brand, Cart, CartItem, Category, DeliveryMethod, Order, OrderItem,
  OrderStatusHistory, Product, ProductImage, ProductVariant, Review,
)


# ---------------------------------------------------------------------------
# Catalogue
# ---------------------------------------------------------------------------
class CategorySerializer(serializers.ModelSerializer):
  class Meta:
    model=Category
    fields='__all__'


class BrandSerializer(serializers.ModelSerializer):
  class Meta:
    model=Brand
    fields='__all__'


class ProductImageSerializer(serializers.ModelSerializer):
  class Meta:
    model=ProductImage
    fields=['id','image','alt_text','sort_order']


class ProductVariantSerializer(serializers.ModelSerializer):
  price=serializers.DecimalField(source='unit_price',max_digits=10,decimal_places=2,read_only=True)

  class Meta:
    model=ProductVariant
    fields=['id','name','sku','price','stock','is_active']


class ProductSerializer(serializers.ModelSerializer):
  category=CategorySerializer(read_only=True)
  brand=BrandSerializer(read_only=True)
  images=ProductImageSerializer(many=True,read_only=True)
  variants=serializers.SerializerMethodField()
  features=serializers.ListField(source='feature_list',child=serializers.CharField(),read_only=True)
  stock=serializers.IntegerField(source='available_stock',read_only=True)
  stock_status=serializers.CharField(read_only=True)
  average_rating=serializers.SerializerMethodField()
  review_count=serializers.SerializerMethodField()

  class Meta:
    model=Product
    fields=['id','category','brand','name','description','features','price','image','images','variants',
            'stock','stock_status','low_stock_threshold','is_active','created_at','average_rating','review_count']

  def get_variants(self,obj):
    return ProductVariantSerializer(obj.active_variants,many=True).data

  # The list view annotates these in one query; fall back to a query for single objects.
  def get_average_rating(self,obj):
    value=getattr(obj,'avg_rating',None)
    if value is None and not hasattr(obj,'avg_rating'):
      from django.db.models import Avg
      value=obj.reviews.filter(status=Review.APPROVED).aggregate(a=Avg('rating'))['a']
    return round(float(value),2) if value is not None else 0

  def get_review_count(self,obj):
    if hasattr(obj,'review_total'):
      return obj.review_total
    return obj.reviews.filter(status=Review.APPROVED).count()


# ---------------------------------------------------------------------------
# Cart
# ---------------------------------------------------------------------------
class CartItemSerializer(serializers.ModelSerializer):
  product_name=serializers.CharField(source='product.name',read_only=True)
  product_price=serializers.DecimalField(source='unit_price',max_digits=10,decimal_places=2,read_only=True)
  product_image=serializers.ImageField(source='product.image',read_only=True)
  variant_name=serializers.SerializerMethodField()
  available_stock=serializers.SerializerMethodField()
  subtotal=serializers.DecimalField(max_digits=12,decimal_places=2,read_only=True)

  class Meta:
    model=CartItem
    fields='__all__'

  def get_variant_name(self,obj):
    return obj.variant.name if obj.variant_id else ''

  def get_available_stock(self,obj):
    if not obj.product.is_active:
      return 0
    return obj.variant.stock if obj.variant_id else obj.product.available_stock


class CartSerializer(serializers.ModelSerializer):
  items=CartItemSerializer(many=True,read_only=True)
  total=serializers.ReadOnlyField()
  class Meta:
    model=Cart
    fields='__all__'


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------
class UserSerializer(serializers.ModelSerializer):
  phone=serializers.SerializerMethodField()

  class Meta:
    model = User
    fields = ['id', 'username', 'email', 'first_name', 'last_name', 'phone', 'is_staff', 'date_joined']
    read_only_fields = ['id', 'username', 'is_staff', 'date_joined']

  def get_phone(self,obj):
    profile=getattr(obj,'userprofile',None)
    return profile.phone if profile else ''


class ProfileUpdateSerializer(serializers.Serializer):
  first_name=serializers.CharField(max_length=150,required=False,allow_blank=True)
  last_name=serializers.CharField(max_length=150,required=False,allow_blank=True)
  email=serializers.EmailField(required=False)
  phone=serializers.CharField(max_length=20,required=False,allow_blank=True)

  def validate_phone(self,value):
    return services.clean_phone(value) if value else ''

  def validate_email(self,value):
    if User.objects.filter(email__iexact=value).exclude(pk=self.context['user'].pk).exists():
      raise serializers.ValidationError('This email is already used by another account.')
    return value


class ChangePasswordSerializer(serializers.Serializer):
  current_password=serializers.CharField(write_only=True)
  new_password=serializers.CharField(write_only=True,min_length=8)
  new_password2=serializers.CharField(write_only=True)

  def validate(self,data):
    user=self.context['user']
    if not user.check_password(data['current_password']):
      raise serializers.ValidationError({'current_password':'Your current password is incorrect.'})
    if data['new_password']!=data['new_password2']:
      raise serializers.ValidationError({'new_password2':'The new passwords do not match.'})
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as DjangoValidationError
    try:
      validate_password(data['new_password'],user)
    except DjangoValidationError as exc:
      raise serializers.ValidationError({'new_password':list(exc.messages)})
    return data


class RegisterSerializer(serializers.ModelSerializer):
  password=serializers.CharField(write_only=True)
  password2=serializers.CharField(write_only=True)
  class Meta:
    model=User
    fields=['username','email','password','password2']

  def validate(self,data):
    if data['password']!=data['password2']:
      raise serializers.ValidationError("Passwords do not match")
    return data
  def create(self,validated_data):
    username=validated_data['username']
    email=validated_data['email']
    password=validated_data['password']
    user=User.objects.create_user(username=username,email=email,password=password)
    return user


# ---------------------------------------------------------------------------
# Addresses
# ---------------------------------------------------------------------------
class AddressSerializer(serializers.ModelSerializer):
  class Meta:
    model=Address
    fields=['id','label','full_name','phone','email','address_line','city','state','postal_code','country','is_default']

  def validate(self,data):
    partial=self.partial
    source=self.instance
    def pick(name):
      return data.get(name,getattr(source,name,'') if source else '')
    try:
      if 'phone' in data or not partial:
        data['phone']=services.clean_phone(pick('phone'))
      if not partial or any(k in data for k in ('address_line','city','state','postal_code','country')):
        data.update(services.clean_address({k:pick(k) for k in ('address_line','city','state','postal_code','country')}))
    except services.CheckoutError as exc:
      raise serializers.ValidationError({exc.field or 'non_field_errors':exc.message})
    if len(str(pick('full_name')).strip())<2:
      raise serializers.ValidationError({'full_name':'Enter the recipient name.'})
    return data


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------
class OrderItemSerializer(serializers.ModelSerializer):
  subtotal=serializers.DecimalField(max_digits=12,decimal_places=2,read_only=True)
  product_image=serializers.SerializerMethodField()

  class Meta:
    model=OrderItem
    fields=['id','product','variant','product_name','variant_name','product_image','quantity','price','subtotal']

  def get_product_image(self,obj):
    name=obj.product.image.name if obj.product_id and obj.product.image else obj.product_image
    if not name:
      return None
    from django.conf import settings
    return f"{settings.MEDIA_URL}{name}"


class OrderStatusHistorySerializer(serializers.ModelSerializer):
  status_display=serializers.CharField(source='get_status_display',read_only=True)
  changed_by_name=serializers.SerializerMethodField()

  class Meta:
    model=OrderStatusHistory
    fields=['id','status','status_display','note','changed_by_name','created_at']

  def get_changed_by_name(self,obj):
    if obj.changed_by_id and obj.changed_by.is_staff:
      return 'Store team'
    return obj.changed_by.username if obj.changed_by_id else ''


class OrderSerializer(serializers.ModelSerializer):
  items=OrderItemSerializer(many=True,read_only=True)
  history=OrderStatusHistorySerializer(many=True,read_only=True)
  status_display=serializers.CharField(source='get_status_display',read_only=True)
  payment_status_display=serializers.CharField(source='get_payment_status_display',read_only=True)
  can_cancel=serializers.BooleanField(source='can_customer_cancel',read_only=True)
  item_count=serializers.SerializerMethodField()

  class Meta:
    model=Order
    fields=['id','order_number','status','status_display','payment_method','payment_status','payment_status_display',
            'subtotal','shipping_charge','discount_amount','total_price','coupon_code','delivery_method_name',
            'contact_name','contact_email','contact_phone','shipping_address','shipping_city','shipping_state',
            'shipping_postal_code','shipping_country','notes','cancel_reason','created_at','updated_at',
            'can_cancel','item_count','items','history']

  def get_item_count(self,obj):
    return sum(i.quantity for i in obj.items.all())


class OrderListSerializer(OrderSerializer):
  """Lighter payload for lists: no status history."""
  class Meta(OrderSerializer.Meta):
    fields=[f for f in OrderSerializer.Meta.fields if f!='history']


class DeliveryMethodSerializer(serializers.ModelSerializer):
  class Meta:
    model=DeliveryMethod
    fields=['id','code','name','description','price','free_over','estimated_days']


# ---------------------------------------------------------------------------
# Reviews
# ---------------------------------------------------------------------------
class ReviewSerializer(serializers.ModelSerializer):
  user_name=serializers.SerializerMethodField()
  is_mine=serializers.SerializerMethodField()

  class Meta:
    model=Review
    fields=['id','product','rating','title','comment','is_verified_purchase','status','user_name','is_mine','created_at','updated_at']
    read_only_fields=['id','product','is_verified_purchase','status','created_at','updated_at']

  def get_user_name(self,obj):
    return obj.user.get_full_name().strip() or obj.user.username

  def get_is_mine(self,obj):
    request=self.context.get('request')
    return bool(request and request.user.is_authenticated and obj.user_id==request.user.id)

  def validate_rating(self,value):
    if not 1<=value<=5:
      raise serializers.ValidationError('Rating must be between 1 and 5.')
    return value

  def validate_comment(self,value):
    return value.strip()[:2000]

  def validate_title(self,value):
    return value.strip()[:120]
