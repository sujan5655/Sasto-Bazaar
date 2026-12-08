from decimal import Decimal

from django.contrib.auth.models import User
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


# ---------------------------------------------------------------------------
# Catalogue
# ---------------------------------------------------------------------------
class Category(models.Model):
  name=models.CharField(max_length=100,unique=True)
  slug=models.SlugField(unique=True)
  # Added: optional image / description / parent (to organise categories)
  description=models.TextField(blank=True)
  image=models.ImageField(upload_to='categories/',blank=True,null=True)
  parent=models.ForeignKey('self',related_name='children',null=True,blank=True,on_delete=models.SET_NULL)
  is_active=models.BooleanField(default=True)

  class Meta:
    verbose_name_plural='categories'
    ordering=['name']

  def __str__(self):
    return self.name


class Brand(models.Model):
  name=models.CharField(max_length=100,unique=True)
  slug=models.SlugField(unique=True)
  description=models.TextField(blank=True)
  logo=models.ImageField(upload_to='brands/',blank=True,null=True)
  is_active=models.BooleanField(default=True)

  class Meta:
    ordering=['name']

  def __str__(self):
    return self.name


class Product(models.Model):
  category=models.ForeignKey(Category,related_name="products",on_delete=models.CASCADE)
  name=models.CharField(max_length=200)
  description=models.TextField(blank=True)
  features=models.TextField(blank=True,help_text='Key features, one per line. Shown on the product page and used by the AI assistant.')
  price=models.DecimalField(max_digits=10,decimal_places=2)

  image=models.ImageField(upload_to='products/',blank=True,null=True)
  created_at=models.DateTimeField(auto_now_add=True)

  # Added for the commerce features
  brand=models.ForeignKey(Brand,related_name='products',null=True,blank=True,on_delete=models.SET_NULL)
  stock=models.PositiveIntegerField(default=0,help_text='Units on hand. Ignored when the product has active variants.')
  low_stock_threshold=models.PositiveIntegerField(default=5)
  is_active=models.BooleanField(default=True)
  updated_at=models.DateTimeField(auto_now=True)

  def __str__(self):
    return self.name

  @property
  def feature_list(self):
    return [line.strip().lstrip('-*• ').strip() for line in (self.features or '').splitlines() if line.strip()][:12]

  @property
  def active_variants(self):
    return [v for v in self.variants.all() if v.is_active]

  @property
  def has_variants(self):
    return len(self.active_variants)>0

  @property
  def available_stock(self):
    """Total sellable units (sum of active variants, or the product's own stock)."""
    if self.has_variants:
      return sum(v.stock for v in self.active_variants)
    return self.stock

  @property
  def stock_status(self):
    qty=self.available_stock
    if qty<=0:
      return 'out_of_stock'
    if qty<=self.low_stock_threshold:
      return 'low_stock'
    return 'in_stock'


class ProductImage(models.Model):
  product=models.ForeignKey(Product,related_name='images',on_delete=models.CASCADE)
  image=models.ImageField(upload_to='products/gallery/')
  alt_text=models.CharField(max_length=200,blank=True)
  sort_order=models.PositiveIntegerField(default=0)

  class Meta:
    ordering=['sort_order','id']

  def __str__(self):
    return f"Image {self.id} of {self.product_id}"


class ProductVariant(models.Model):
  """A purchasable option of a product (e.g. 'Large / Red') with its own stock and optional price."""
  product=models.ForeignKey(Product,related_name='variants',on_delete=models.CASCADE)
  name=models.CharField(max_length=120)
  sku=models.CharField(max_length=64,blank=True)
  price=models.DecimalField(max_digits=10,decimal_places=2,null=True,blank=True,help_text='Leave empty to use the product price.')
  stock=models.PositiveIntegerField(default=0)
  is_active=models.BooleanField(default=True)

  class Meta:
    ordering=['id']
    unique_together=[('product','name')]

  def __str__(self):
    return f"{self.product.name} - {self.name}"

  @property
  def unit_price(self):
    return self.price if self.price is not None else self.product.price


# ---------------------------------------------------------------------------
# Customers
# ---------------------------------------------------------------------------
class UserProfile(models.Model):
  user=models.OneToOneField(User,on_delete=models.CASCADE)
  phone=models.CharField(max_length=15,blank=True)
  address=models.TextField(blank=True)

  def __str__(self):
    return self.user.username


class Address(models.Model):
  user=models.ForeignKey(User,related_name='addresses',on_delete=models.CASCADE)
  label=models.CharField(max_length=50,blank=True,help_text='e.g. Home, Office')
  full_name=models.CharField(max_length=120)
  phone=models.CharField(max_length=20)
  email=models.EmailField(blank=True)
  address_line=models.CharField(max_length=255)
  city=models.CharField(max_length=100)
  state=models.CharField(max_length=100)
  postal_code=models.CharField(max_length=20)
  country=models.CharField(max_length=100,default='Nepal')
  is_default=models.BooleanField(default=False)
  created_at=models.DateTimeField(auto_now_add=True)

  class Meta:
    ordering=['-is_default','-id']
    verbose_name_plural='addresses'

  def __str__(self):
    return f"{self.full_name}, {self.city}"


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------
class Coupon(models.Model):
  PERCENTAGE='percentage'
  FIXED='fixed'
  TYPE_CHOICES=[(PERCENTAGE,'Percentage'),(FIXED,'Fixed amount')]

  code=models.CharField(max_length=40,unique=True)
  description=models.CharField(max_length=255,blank=True)
  discount_type=models.CharField(max_length=12,choices=TYPE_CHOICES,default=PERCENTAGE)
  value=models.DecimalField(max_digits=10,decimal_places=2,validators=[MinValueValidator(Decimal('0.01'))])
  min_purchase=models.DecimalField(max_digits=10,decimal_places=2,default=0)
  max_discount=models.DecimalField(max_digits=10,decimal_places=2,null=True,blank=True,help_text='Cap for percentage coupons.')
  start_date=models.DateTimeField(null=True,blank=True)
  end_date=models.DateTimeField(null=True,blank=True)
  usage_limit=models.PositiveIntegerField(null=True,blank=True,help_text='Total redemptions allowed. Empty = unlimited.')
  per_user_limit=models.PositiveIntegerField(null=True,blank=True,default=1,help_text='Redemptions allowed per customer. Empty = unlimited.')
  is_active=models.BooleanField(default=True)
  created_at=models.DateTimeField(auto_now_add=True)

  class Meta:
    ordering=['-created_at']

  def save(self,*args,**kwargs):
    self.code=(self.code or '').strip().upper()
    super().save(*args,**kwargs)

  def __str__(self):
    return self.code

  @property
  def times_used(self):
    return self.usages.filter(released=False).count()


# ---------------------------------------------------------------------------
# Delivery / orders
# ---------------------------------------------------------------------------
class DeliveryMethod(models.Model):
  code=models.SlugField(unique=True)
  name=models.CharField(max_length=80)
  description=models.CharField(max_length=200,blank=True)
  price=models.DecimalField(max_digits=10,decimal_places=2,default=0)
  free_over=models.DecimalField(max_digits=10,decimal_places=2,null=True,blank=True,help_text='Shipping is free when the discounted subtotal reaches this amount.')
  estimated_days=models.CharField(max_length=40,blank=True)
  is_active=models.BooleanField(default=True)
  sort_order=models.PositiveIntegerField(default=0)

  class Meta:
    ordering=['sort_order','id']

  def __str__(self):
    return self.name

  def charge_for(self,amount):
    if self.free_over is not None and amount>=self.free_over:
      return Decimal('0.00')
    return self.price


class Order(models.Model):
  PENDING='pending'
  CONFIRMED='confirmed'
  PROCESSING='processing'
  SHIPPED='shipped'
  DELIVERED='delivered'
  CANCELLED='cancelled'
  STATUS_CHOICES=[
    (PENDING,'Pending'),(CONFIRMED,'Confirmed'),(PROCESSING,'Processing'),
    (SHIPPED,'Shipped'),(DELIVERED,'Delivered'),(CANCELLED,'Cancelled'),
  ]
  # status -> statuses an admin may move the order to
  TRANSITIONS={
    PENDING:[CONFIRMED,CANCELLED],
    CONFIRMED:[PROCESSING,CANCELLED],
    PROCESSING:[SHIPPED,CANCELLED],
    SHIPPED:[DELIVERED],
    DELIVERED:[],
    CANCELLED:[],
  }
  # statuses in which the customer may still cancel their own order
  CUSTOMER_CANCELLABLE=[PENDING,CONFIRMED]

  PAY_PENDING='pending'
  PAY_PAID='paid'
  PAY_REFUNDED='refunded'
  PAY_CANCELLED='cancelled'
  PAYMENT_STATUS_CHOICES=[
    (PAY_PENDING,'Pending'),(PAY_PAID,'Paid'),(PAY_REFUNDED,'Refunded'),(PAY_CANCELLED,'Cancelled'),
  ]

  user=models.ForeignKey(User,on_delete=models.CASCADE,null=True,blank=True)
  created_at=models.DateTimeField(auto_now_add=True)
  total_price=models.DecimalField(max_digits=10,decimal_places=2)  # final total (kept for backwards compatibility)

  order_number=models.CharField(max_length=32,unique=True,null=True,blank=True)
  status=models.CharField(max_length=12,choices=STATUS_CHOICES,default=PENDING,db_index=True)
  payment_method=models.CharField(max_length=20,default='COD')
  payment_status=models.CharField(max_length=12,choices=PAYMENT_STATUS_CHOICES,default=PAY_PENDING)

  subtotal=models.DecimalField(max_digits=10,decimal_places=2,default=0)
  shipping_charge=models.DecimalField(max_digits=10,decimal_places=2,default=0)
  discount_amount=models.DecimalField(max_digits=10,decimal_places=2,default=0)
  coupon=models.ForeignKey(Coupon,related_name='orders',null=True,blank=True,on_delete=models.SET_NULL)
  coupon_code=models.CharField(max_length=40,blank=True)

  delivery_method=models.ForeignKey(DeliveryMethod,null=True,blank=True,on_delete=models.SET_NULL)
  delivery_method_name=models.CharField(max_length=80,blank=True)

  # Shipping snapshot (copied so later address edits never rewrite history)
  contact_name=models.CharField(max_length=120,blank=True)
  contact_email=models.EmailField(blank=True)
  contact_phone=models.CharField(max_length=20,blank=True)
  shipping_address=models.CharField(max_length=255,blank=True)
  shipping_city=models.CharField(max_length=100,blank=True)
  shipping_state=models.CharField(max_length=100,blank=True)
  shipping_postal_code=models.CharField(max_length=20,blank=True)
  shipping_country=models.CharField(max_length=100,blank=True)
  notes=models.TextField(blank=True)

  idempotency_key=models.CharField(max_length=64,null=True,blank=True,unique=True)
  cancel_reason=models.CharField(max_length=255,blank=True)
  updated_at=models.DateTimeField(auto_now=True)

  class Meta:
    ordering=['-created_at','-id']

  def __str__(self):
    return self.order_number or f"Order {self.id}"

  @property
  def can_customer_cancel(self):
    return self.status in self.CUSTOMER_CANCELLABLE


class OrderItem(models.Model):
  order=models.ForeignKey(Order,related_name='items',on_delete=models.CASCADE)
  # SET_NULL so deleting a product from the catalogue never erases order history
  product=models.ForeignKey(Product,on_delete=models.SET_NULL,null=True,blank=True)
  variant=models.ForeignKey(ProductVariant,on_delete=models.SET_NULL,null=True,blank=True)
  quantity=models.PositiveIntegerField(default=1)
  price=models.DecimalField(max_digits=10,decimal_places=2)  # unit price at purchase time
  product_name=models.CharField(max_length=200,blank=True)
  variant_name=models.CharField(max_length=120,blank=True)
  product_image=models.CharField(max_length=255,blank=True)

  def __str__(self):
    return f"{self.quantity} * {self.product_name or self.product_id}"

  @property
  def subtotal(self):
    return self.price*self.quantity


class OrderStatusHistory(models.Model):
  order=models.ForeignKey(Order,related_name='history',on_delete=models.CASCADE)
  status=models.CharField(max_length=12,choices=Order.STATUS_CHOICES)
  note=models.CharField(max_length=255,blank=True)
  changed_by=models.ForeignKey(User,null=True,blank=True,on_delete=models.SET_NULL)
  created_at=models.DateTimeField(default=timezone.now)

  class Meta:
    ordering=['created_at','id']
    verbose_name_plural='order status history'

  def __str__(self):
    return f"{self.order_id}: {self.status}"


class CouponUsage(models.Model):
  coupon=models.ForeignKey(Coupon,related_name='usages',on_delete=models.CASCADE)
  user=models.ForeignKey(User,related_name='coupon_usages',on_delete=models.CASCADE)
  order=models.OneToOneField(Order,related_name='coupon_usage',on_delete=models.CASCADE)
  discount_amount=models.DecimalField(max_digits=10,decimal_places=2)
  released=models.BooleanField(default=False,help_text='True when the order was cancelled and the redemption was given back.')
  created_at=models.DateTimeField(auto_now_add=True)

  def __str__(self):
    return f"{self.coupon.code} by {self.user_id}"


# ---------------------------------------------------------------------------
# Cart (existing) – now variant aware
# ---------------------------------------------------------------------------
class Cart(models.Model):
  user=models.ForeignKey(User,on_delete=models.CASCADE,null=True,blank=True)
  created_at=models.DateTimeField(auto_now_add=True)
  def __str__(self):
    return f"Cart {self.id} for {self.user}"
  @property
  def total(self):
    return sum(item.subtotal for item in self.items.all())

class CartItem(models.Model):
  cart=models.ForeignKey(Cart,related_name='items',on_delete=models.CASCADE)
  product=models.ForeignKey(Product,on_delete=models.CASCADE)
  variant=models.ForeignKey(ProductVariant,null=True,blank=True,on_delete=models.CASCADE)
  quantity=models.PositiveIntegerField(default=1)
  def __str__(self):
    return f"{self.quantity}* {self.product.name}"
  @property
  def unit_price(self):
    return self.variant.unit_price if self.variant_id else self.product.price
  @property
  def subtotal(self):
    return self.quantity*self.unit_price


# ---------------------------------------------------------------------------
# Reviews
# ---------------------------------------------------------------------------
class Review(models.Model):
  PENDING='pending'
  APPROVED='approved'
  REJECTED='rejected'
  STATUS_CHOICES=[(PENDING,'Pending'),(APPROVED,'Approved'),(REJECTED,'Rejected')]

  product=models.ForeignKey(Product,related_name='reviews',on_delete=models.CASCADE)
  user=models.ForeignKey(User,related_name='reviews',on_delete=models.CASCADE)
  rating=models.PositiveSmallIntegerField(validators=[MinValueValidator(1),MaxValueValidator(5)])
  title=models.CharField(max_length=120,blank=True)
  comment=models.TextField(blank=True)
  is_verified_purchase=models.BooleanField(default=False)
  status=models.CharField(max_length=10,choices=STATUS_CHOICES,default=PENDING,db_index=True)
  created_at=models.DateTimeField(auto_now_add=True)
  updated_at=models.DateTimeField(auto_now=True)

  class Meta:
    ordering=['-created_at']
    constraints=[models.UniqueConstraint(fields=['product','user'],name='one_review_per_user_per_product')]

  def __str__(self):
    return f"{self.rating}* {self.product.name} by {self.user.username}"


# ---------------------------------------------------------------------------
# Inventory
# ---------------------------------------------------------------------------
class StockMovement(models.Model):
  ORDER='order'
  CANCEL='cancel'
  ADJUSTMENT='adjustment'
  RESTOCK='restock'
  INITIAL='initial'
  REASON_CHOICES=[(ORDER,'Order placed'),(CANCEL,'Order cancelled'),(ADJUSTMENT,'Manual adjustment'),
                  (RESTOCK,'Restock'),(INITIAL,'Initial stock')]

  product=models.ForeignKey(Product,related_name='stock_movements',on_delete=models.CASCADE)
  variant=models.ForeignKey(ProductVariant,related_name='stock_movements',null=True,blank=True,on_delete=models.SET_NULL)
  change=models.IntegerField()
  quantity_after=models.IntegerField()
  reason=models.CharField(max_length=12,choices=REASON_CHOICES)
  note=models.CharField(max_length=255,blank=True)
  order=models.ForeignKey(Order,null=True,blank=True,on_delete=models.SET_NULL)
  created_by=models.ForeignKey(User,null=True,blank=True,on_delete=models.SET_NULL)
  created_at=models.DateTimeField(auto_now_add=True)

  class Meta:
    ordering=['-created_at','-id']

  def __str__(self):
    return f"{self.product_id} {self.change:+d} ({self.reason})"
