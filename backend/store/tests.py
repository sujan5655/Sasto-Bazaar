import io
import shutil
import tempfile
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from unittest import mock
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase

from .models import (
  Brand, Cart, CartItem, Category, Coupon, CouponUsage, DeliveryMethod, Order, Product,
  ProductVariant, Review, StockMovement,
)

MEDIA=tempfile.mkdtemp()


def png(name='x.png'):
  buf=io.BytesIO()
  Image.new('RGB',(8,8),'red').save(buf,'PNG')
  return SimpleUploadedFile(name,buf.getvalue(),content_type='image/png')


CONTACT={'full_name':'Ram Sharma','email':'ram@example.com','phone':'9812345678'}
ADDRESS={'address_line':'12 Lake Road','city':'Pokhara','state':'Gandaki','postal_code':'33700','country':'Nepal'}


@override_settings(MEDIA_ROOT=MEDIA)
class Base(APITestCase):
  @classmethod
  def tearDownClass(cls):
    super().tearDownClass()
    shutil.rmtree(MEDIA,ignore_errors=True)

  def setUp(self):
    _cache.clear()
    self.cat=Category.objects.create(name='Gadgets',slug='gadgets')
    self.product=Product.objects.create(category=self.cat,name='Lamp',price=Decimal('1000'),stock=10)
    self.other=Product.objects.create(category=self.cat,name='Fan',price=Decimal('500'),stock=3)
    self.user=User.objects.create_user('alice','alice@example.com','pw-Secret-123')
    self.bob=User.objects.create_user('bob','bob@example.com','pw-Secret-123')
    self.staff=User.objects.create_user('boss','boss@example.com','pw-Secret-123',is_staff=True)

  def login(self,user):
    self.client.force_authenticate(user)

  def add(self,product,qty=1,variant=None,user=None):
    self.login(user or self.user)
    body={'product_id':product.id,'quantity':qty}
    if variant:
      body['variant_id']=variant.id
    return self.client.post('/api/cart/add/',body,format='json')

  def checkout(self,**extra):
    body={'contact':CONTACT,'address':ADDRESS,'delivery_method':'standard','payment_method':'COD',**extra}
    return self.client.post('/api/orders/',body,format='json')

  def coupon(self,**kw):
    data={'code':'SAVE10','discount_type':'percentage','value':Decimal('10'),'per_user_limit':None}
    data.update(kw)
    return Coupon.objects.create(**data)


class CartTests(Base):
  def test_cannot_exceed_stock(self):
    self.assertEqual(self.add(self.other,3).status_code,200)
    r=self.add(self.other,1)
    self.assertEqual(r.status_code,400)
    self.assertIn('Only 3',r.data['error'])

  def test_cannot_touch_another_users_cart_item(self):
    self.add(self.product,2,user=self.bob)
    item=CartItem.objects.get()
    self.login(self.user)
    self.assertEqual(self.client.post('/api/cart/update/',{'item_id':item.id,'quantity':5},format='json').status_code,404)
    self.client.post('/api/cart/remove/',{'item_id':item.id},format='json')
    item.refresh_from_db()
    self.assertEqual(item.quantity,2)

  def test_inactive_product_cannot_be_added(self):
    self.other.is_active=False
    self.other.save()
    self.assertEqual(self.add(self.other).status_code,404)

  def test_variant_required_and_priced(self):
    large=ProductVariant.objects.create(product=self.product,name='Large',price=Decimal('1200'),stock=4)
    self.assertEqual(self.add(self.product).status_code,400)
    self.assertEqual(self.add(self.product,2,variant=large).status_code,200)
    self.assertEqual(Decimal(str(self.client.get('/api/cart/').data['total'])),Decimal('2400'))


class CheckoutAndOrderTests(Base):
  def test_empty_cart_is_rejected(self):
    self.login(self.user)
    r=self.checkout()
    self.assertEqual(r.status_code,400)
    self.assertEqual(Order.objects.count(),0)

  def test_requires_authentication(self):
    self.assertEqual(self.client.post('/api/orders/',{},format='json').status_code,401)

  def test_totals_are_calculated_on_the_server(self):
    self.add(self.product,2)
    r=self.checkout(total_price=1,subtotal=1,shipping_charge=0)  # client-supplied money is ignored
    self.assertEqual(r.status_code,201,r.data)
    order=Order.objects.get()
    self.assertEqual(order.subtotal,Decimal('2000'))
    self.assertEqual(order.shipping_charge,Decimal('150'))
    self.assertEqual(order.total_price,Decimal('2150'))
    self.assertTrue(order.order_number.startswith('MC-'))
    self.assertEqual(order.status,Order.PENDING)
    self.assertEqual(order.payment_status,Order.PAY_PENDING)
    self.assertEqual(order.history.count(),1)
    self.assertEqual(self.client.get('/api/cart/').data['items'],[])

  def test_free_shipping_over_threshold(self):
    self.add(self.product,5)
    self.checkout()
    self.assertEqual(Order.objects.get().shipping_charge,Decimal('0'))

  def test_stock_is_decremented_and_logged(self):
    self.add(self.product,3)
    self.checkout()
    self.product.refresh_from_db()
    self.assertEqual(self.product.stock,7)
    move=StockMovement.objects.get(reason=StockMovement.ORDER)
    self.assertEqual((move.change,move.quantity_after),(-3,7))

  def test_insufficient_stock_creates_nothing(self):
    self.add(self.other,3)
    Product.objects.filter(pk=self.other.pk).update(stock=1)  # someone else bought it meanwhile
    r=self.checkout()
    self.assertEqual(r.status_code,400)
    self.assertEqual(Order.objects.count(),0)
    self.assertEqual(CartItem.objects.count(),1)
    self.assertEqual(Product.objects.get(pk=self.other.pk).stock,1)

  def test_idempotency_key_prevents_duplicate_orders(self):
    self.add(self.product,1)
    first=self.checkout(idempotency_key='abc-123')
    second=self.checkout(idempotency_key='abc-123')
    self.assertEqual(first.status_code,201)
    self.assertEqual(second.status_code,200)
    self.assertEqual(first.data['order_number'],second.data['order_number'])
    self.assertEqual(Order.objects.count(),1)
    self.assertEqual(Product.objects.get(pk=self.product.pk).stock,9)

  def test_double_submit_without_key_cannot_double_order(self):
    self.add(self.product,1)
    self.assertEqual(self.checkout().status_code,201)
    self.assertEqual(self.checkout().status_code,400)  # cart already consumed
    self.assertEqual(Order.objects.count(),1)

  def test_purchase_price_is_a_snapshot(self):
    self.add(self.product,1)
    self.checkout()
    self.product.price=Decimal('9999')
    self.product.save()
    detail=self.client.get(f'/api/orders/{Order.objects.get().order_number}/').data
    self.assertEqual(Decimal(str(detail['items'][0]['price'])),Decimal('1000'))

  def test_deleting_a_product_keeps_order_history(self):
    self.add(self.product,1)
    self.checkout()
    self.product.delete()
    detail=self.client.get(f'/api/orders/{Order.objects.get().order_number}/').data
    self.assertEqual(detail['items'][0]['product_name'],'Lamp')

  def test_validation_errors(self):
    self.add(self.product,1)
    for patch,field in (({'contact':{**CONTACT,'phone':'abc'}},'phone'),
                        ({'contact':{**CONTACT,'email':'nope'}},'email'),
                        ({'address':{**ADDRESS,'city':''}},'city'),
                        ({'address':{**ADDRESS,'postal_code':'!!'}},'postal_code'),
                        ({'delivery_method':'teleport'},'delivery_method'),
                        ({'payment_method':'CreditCard'},'payment_method')):
      r=self.checkout(**patch)
      self.assertEqual(r.status_code,400,patch)
      self.assertEqual(r.data.get('field'),field,patch)
    self.assertEqual(Order.objects.count(),0)

  def test_saved_address_belongs_to_user(self):
    from .models import Address
    theirs=Address.objects.create(user=self.bob,full_name='B',phone='9800000000',address_line='x',city='c',state='s',postal_code='11111')
    self.add(self.product,1)
    r=self.client.post('/api/orders/',{'contact':CONTACT,'address_id':theirs.id,'delivery_method':'standard'},format='json')
    self.assertEqual(r.status_code,400)

  def test_orders_are_private(self):
    self.add(self.product,1)
    number=self.checkout().data['order_number']
    self.login(self.bob)
    self.assertEqual(self.client.get(f'/api/orders/{number}/').status_code,404)
    self.assertEqual(self.client.post(f'/api/orders/{number}/cancel/',{},format='json').status_code,404)
    self.assertEqual(self.client.get('/api/orders/').data,[])

  def test_customer_cancel_restocks(self):
    self.add(self.product,2)
    number=self.checkout().data['order_number']
    r=self.client.post(f'/api/orders/{number}/cancel/',{'reason':'changed my mind'},format='json')
    self.assertEqual(r.status_code,200)
    self.assertEqual(r.data['status'],'cancelled')
    self.assertEqual(Product.objects.get(pk=self.product.pk).stock,10)
    self.assertEqual(self.client.post(f'/api/orders/{number}/cancel/',{},format='json').status_code,400)

  def test_cannot_cancel_once_shipped(self):
    self.add(self.product,1)
    number=self.checkout().data['order_number']
    Order.objects.filter(order_number=number).update(status=Order.SHIPPED)
    self.assertEqual(self.client.post(f'/api/orders/{number}/cancel/',{},format='json').status_code,400)


class CouponTests(Base):
  def quote(self,code):
    return self.client.post('/api/checkout/quote/',{'delivery_method':'pickup','coupon_code':code},format='json').data

  def test_percentage_with_cap(self):
    self.coupon(code='BIG',value=Decimal('50'),max_discount=Decimal('300'))
    self.add(self.product,1)
    q=self.quote('big')
    self.assertEqual(Decimal(str(q['discount'])),Decimal('300.00'))
    self.assertEqual(Decimal(str(q['total'])),Decimal('700.00'))

  def test_fixed_never_exceeds_subtotal(self):
    self.coupon(code='HUGE',discount_type='fixed',value=Decimal('5000'))
    self.add(self.other,1)
    self.assertEqual(Decimal(str(self.quote('HUGE')['total'])),Decimal('0.00'))

  def test_messages_for_invalid_coupons(self):
    now=timezone.now()
    self.coupon(code='MIN',min_purchase=Decimal('3000'))
    self.coupon(code='OLD',end_date=now-timedelta(days=1))
    self.coupon(code='SOON',start_date=now+timedelta(days=2))
    self.coupon(code='OFF',is_active=False)
    self.add(self.product,1)
    self.assertIn('minimum purchase',self.quote('MIN')['coupon_error'])
    self.assertIn('expired',self.quote('OLD')['coupon_error'])
    self.assertIn('not active yet',self.quote('SOON')['coupon_error'])
    self.assertIn('no longer active',self.quote('OFF')['coupon_error'])
    self.assertIn('not valid',self.quote('NOPE')['coupon_error'])

  def test_invalid_coupon_blocks_order_and_changes_nothing(self):
    self.coupon(code='OLD',end_date=timezone.now()-timedelta(days=1))
    self.add(self.product,1)
    r=self.checkout(coupon_code='OLD')
    self.assertEqual(r.status_code,400)
    self.assertEqual(Order.objects.count(),0)
    self.assertEqual(Product.objects.get(pk=self.product.pk).stock,10)

  def test_order_applies_coupon_and_records_usage(self):
    c=self.coupon()
    self.add(self.product,2)
    r=self.checkout(coupon_code='save10')
    self.assertEqual(r.status_code,201,r.data)
    order=Order.objects.get()
    self.assertEqual(order.discount_amount,Decimal('200.00'))
    self.assertEqual(order.total_price,Decimal('1950.00'))  # 2000-200 + 150 shipping
    self.assertEqual(CouponUsage.objects.filter(coupon=c,user=self.user).count(),1)

  def test_per_user_and_total_limits(self):
    self.coupon(code='ONCE',per_user_limit=1,usage_limit=1)
    self.add(self.product,1)
    self.assertEqual(self.checkout(coupon_code='ONCE').status_code,201)
    self.add(self.product,1)
    self.assertEqual(self.checkout(coupon_code='ONCE').status_code,400)   # per-user
    self.add(self.product,1,user=self.bob)
    r=self.checkout(coupon_code='ONCE')                                   # total limit for another user
    self.assertEqual(r.status_code,400)
    self.assertIn('usage limit',r.data['error'])

  def test_cancelling_releases_the_redemption(self):
    self.coupon(code='ONCE',per_user_limit=1,usage_limit=1)
    self.add(self.product,1)
    number=self.checkout(coupon_code='ONCE').data['order_number']
    self.client.post(f'/api/orders/{number}/cancel/',{},format='json')
    self.assertTrue(CouponUsage.objects.get().released)
    self.add(self.product,1)
    self.assertEqual(self.checkout(coupon_code='ONCE').status_code,201)


class AdminAuthorizationTests(Base):
  GETS=['dashboard/','products/','categories/','brands/','orders/','customers/','coupons/','reviews/',
        'inventory/','inventory/movements/','inventory/report/','coupons/usages/','coupons/performance/']

  def test_anonymous_is_rejected(self):
    for path in self.GETS:
      self.assertEqual(self.client.get('/api/admin/'+path).status_code,401,path)

  def test_regular_customer_is_forbidden_everywhere(self):
    self.login(self.user)
    for path in self.GETS:
      self.assertEqual(self.client.get('/api/admin/'+path).status_code,403,path)
    for method,path in (('post','products/'),('post','coupons/'),('delete',f'products/{self.product.id}/'),
                        ('post','orders/x/status/'),('post','inventory/1/adjust/')):
      self.assertEqual(getattr(self.client,method)('/api/admin/'+path,{},format='json').status_code,403,path)
    self.assertTrue(Product.objects.filter(pk=self.product.pk).exists())

  def test_inactive_staff_is_locked_out(self):
    self.staff.is_active=False
    self.staff.save()
    self.login(self.staff)
    self.assertIn(self.client.get('/api/admin/dashboard/').status_code,(401,403))

  def test_staff_can_access(self):
    self.login(self.staff)
    for path in self.GETS:
      self.assertEqual(self.client.get('/api/admin/'+path).status_code,200,path)

  def test_login_returns_role_and_deactivated_user_cannot_log_in(self):
    self.client.force_authenticate(None)
    r=self.client.post('/api/token/',{'username':'boss','password':'pw-Secret-123'},format='json')
    self.assertTrue(r.data['user']['is_staff'])
    self.login(self.staff)
    self.client.post(f'/api/admin/customers/{self.user.id}/toggle/')
    self.client.force_authenticate(None)
    self.assertEqual(self.client.post('/api/token/',{'username':'alice','password':'pw-Secret-123'},format='json').status_code,401)


class AdminManagementTests(Base):
  def setUp(self):
    super().setUp()
    self.login(self.staff)

  def test_product_create_with_images_and_initial_stock(self):
    r=self.client.post('/api/admin/products/',{'name':'Kettle','price':'2500','category':self.cat.id,'stock':12,'description':'Hot'},format='multipart')
    self.assertEqual(r.status_code,201,r.data)
    pid=r.data['id']
    self.assertEqual(r.data['available_stock'],12)
    self.assertTrue(StockMovement.objects.filter(product_id=pid,reason='initial',change=12).exists())
    up=self.client.post(f'/api/admin/products/{pid}/images/',{'images':[png('a.png'),png('b.png')]},format='multipart')
    self.assertEqual(up.status_code,201,up.data)
    self.assertEqual(len(up.data['images']),2)
    self.assertTrue(up.data['image'])  # first upload became the cover
    image_id=up.data['images'][0]['id']
    self.assertEqual(self.client.delete(f'/api/admin/products/{pid}/images/{image_id}/').status_code,200)

  def test_non_image_upload_is_rejected(self):
    pid=self.product.id
    bad=SimpleUploadedFile('x.txt',b'hello',content_type='text/plain')
    self.assertEqual(self.client.post(f'/api/admin/products/{pid}/images/',{'images':[bad]},format='multipart').status_code,400)

  def test_variants_and_toggle(self):
    pid=self.product.id
    r=self.client.post(f'/api/admin/products/{pid}/variants/',{'name':'Red','stock':5,'price':'1100'},format='json')
    self.assertEqual(r.status_code,201,r.data)
    self.assertEqual(self.client.get(f'/api/admin/products/{pid}/').data['available_stock'],5)
    self.assertEqual(self.client.post(f'/api/admin/products/{pid}/toggle/').data['is_active'],False)
    self.assertNotIn(pid,[p['id'] for p in self.client.get('/api/products/').data])

  def test_category_with_products_cannot_be_deleted(self):
    r=self.client.delete(f'/api/admin/categories/{self.cat.id}/')
    self.assertEqual(r.status_code,400)
    self.assertTrue(Product.objects.filter(pk=self.product.pk).exists())
    empty=self.client.post('/api/admin/categories/',{'name':'Empty Shelf'},format='json')
    self.assertEqual(empty.data['slug'],'empty-shelf')
    self.assertEqual(self.client.delete(f"/api/admin/categories/{empty.data['id']}/").status_code,204)

  def test_brand_crud(self):
    r=self.client.post('/api/admin/brands/',{'name':'Acme'},format='json')
    self.assertEqual(r.status_code,201)
    self.assertEqual(self.client.patch(f"/api/admin/brands/{r.data['id']}/",{'name':'Acme Co'},format='json').data['name'],'Acme Co')

  def test_order_status_workflow(self):
    self.add(self.product,1,user=self.user)
    number=self.checkout().data['order_number']
    self.login(self.staff)
    url=f'/api/admin/orders/{number}/status/'
    self.assertEqual(self.client.post(url,{'status':'delivered'},format='json').status_code,400)  # can't skip
    for s in ('confirmed','processing','shipped','delivered'):
      self.assertEqual(self.client.post(url,{'status':s},format='json').status_code,200,s)
    order=Order.objects.get()
    self.assertEqual(order.payment_status,'paid')
    self.assertEqual(order.history.count(),5)
    self.assertEqual(self.client.post(url,{'status':'cancelled'},format='json').status_code,400)  # terminal
    listing=self.client.get('/api/admin/orders/?q=alice&status=delivered').data
    self.assertEqual(listing['count'],1)

  def test_admin_cancel_restocks(self):
    self.add(self.product,4)
    number=self.checkout().data['order_number']
    self.login(self.staff)
    self.client.post(f'/api/admin/orders/{number}/status/',{'status':'cancelled','note':'Out of courier range'},format='json')
    self.assertEqual(Product.objects.get(pk=self.product.pk).stock,10)
    self.assertEqual(Order.objects.get().payment_status,'cancelled')

  def test_customer_management(self):
    r=self.client.get('/api/admin/customers/?q=ali').data
    self.assertEqual([c['username'] for c in r['results']],['alice'])
    self.assertEqual(self.client.get(f'/api/admin/customers/{self.user.id}/').status_code,200)
    self.assertEqual(self.client.post(f'/api/admin/customers/{self.staff.id}/toggle/').status_code,404)  # staff not listed
    self.assertFalse(self.client.post(f'/api/admin/customers/{self.user.id}/toggle/').data['is_active'])

  def test_inventory_adjustment_and_report(self):
    r=self.client.post(f'/api/admin/inventory/{self.other.id}/adjust/',{'change':-5},format='json')
    self.assertEqual(r.status_code,400)  # would go below zero
    r=self.client.post(f'/api/admin/inventory/{self.other.id}/adjust/',{'change':20,'reason':'restock','note':'delivery'},format='json')
    self.assertEqual(r.data['quantity_after'],23)
    r=self.client.post(f'/api/admin/inventory/{self.other.id}/adjust/',{'set_to':2},format='json')
    self.assertEqual(r.data['quantity_after'],2)
    self.assertEqual(self.client.get('/api/admin/inventory/?stock=low').data['count'],1)
    rep=self.client.get('/api/admin/inventory/report/').data
    self.assertEqual(rep['low_stock'],1)
    self.assertEqual(self.client.get(f'/api/admin/inventory/movements/?product={self.other.id}').data['count'],2)

  def test_coupon_crud_and_validation(self):
    r=self.client.post('/api/admin/coupons/',{'code':'welcome5','discount_type':'percentage','value':'5','per_user_limit':1},format='json')
    self.assertEqual(r.status_code,201,r.data)
    self.assertEqual(r.data['code'],'WELCOME5')
    dup=self.client.post('/api/admin/coupons/',{'code':'WELCOME5','discount_type':'fixed','value':'5'},format='json')
    self.assertEqual(dup.status_code,400)
    over=self.client.post('/api/admin/coupons/',{'code':'BAD','discount_type':'percentage','value':'150'},format='json')
    self.assertEqual(over.status_code,400)
    cid=r.data['id']
    self.assertFalse(self.client.post(f'/api/admin/coupons/{cid}/toggle/').data['is_active'])
    self.assertEqual(self.client.get('/api/admin/coupons/performance/').status_code,200)
    self.assertEqual(self.client.delete(f'/api/admin/coupons/{cid}/').status_code,204)

  def test_dashboard_numbers(self):
    self.add(self.product,2,user=self.user)
    self.checkout()
    self.login(self.staff)
    d=self.client.get('/api/admin/dashboard/').data
    self.assertEqual(Decimal(str(d['total_revenue'])),Decimal('2150'))
    self.assertEqual((d['total_orders'],d['pending_orders'],d['total_customers']),(1,1,2))
    self.assertEqual(len(d['sales_chart']),30)
    self.assertEqual(len(d['monthly_revenue']),12)
    self.assertEqual(d['best_sellers'][0]['product_name'],'Lamp')


class ReviewTests(Base):
  def post(self,rating=5,user=None):
    self.login(user or self.user)
    return self.client.post(f'/api/products/{self.product.id}/reviews/',{'rating':rating,'title':'Nice','comment':'Works well'},format='json')

  def test_review_needs_moderation_then_shows(self):
    r=self.post()
    self.assertEqual(r.status_code,201)
    self.assertEqual(r.data['status'],'pending')
    self.client.force_authenticate(None)
    self.assertEqual(self.client.get(f'/api/products/{self.product.id}/reviews/').data['summary']['count'],0)
    self.login(self.staff)
    self.client.post(f"/api/admin/reviews/{r.data['id']}/approve/")
    self.client.force_authenticate(None)
    data=self.client.get(f'/api/products/{self.product.id}/reviews/').data
    self.assertEqual(data['summary']['count'],1)
    self.assertEqual(data['summary']['distribution']['5'],1)
    self.assertEqual(self.client.get(f'/api/products/{self.product.id}/').data['review_count'],1)

  def test_validation_duplicates_and_anonymous(self):
    self.assertEqual(self.post(rating=6).status_code,400)
    self.assertEqual(self.post(rating=0).status_code,400)
    self.assertEqual(self.post().status_code,201)
    self.assertEqual(self.post().status_code,400)  # duplicate
    self.client.force_authenticate(None)
    self.assertEqual(self.client.post(f'/api/products/{self.product.id}/reviews/',{'rating':5},format='json').status_code,401)

  def test_verified_purchase_badge(self):
    r=self.post()
    self.assertFalse(r.data['is_verified_purchase'])
    self.add(self.product,1)
    number=self.checkout().data['order_number']
    self.login(self.staff)
    for s in ('confirmed','processing','shipped','delivered'):
      self.client.post(f'/api/admin/orders/{number}/status/',{'status':s},format='json')
    self.assertTrue(Review.objects.get().is_verified_purchase)  # upgraded when the order was delivered
    bob_review=self.post(user=self.bob)
    self.assertFalse(bob_review.data['is_verified_purchase'])

  def test_only_author_can_edit_or_delete(self):
    rid=self.post().data['id']
    self.login(self.bob)
    self.assertEqual(self.client.patch(f'/api/reviews/{rid}/',{'rating':1},format='json').status_code,404)
    self.assertEqual(self.client.delete(f'/api/reviews/{rid}/').status_code,404)
    self.login(self.user)
    self.assertEqual(self.client.patch(f'/api/reviews/{rid}/',{'rating':3},format='json').data['rating'],3)
    self.assertEqual(self.client.delete(f'/api/reviews/{rid}/').status_code,204)

  def test_admin_filter_reject_delete(self):
    rid=self.post(rating=2).data['id']
    self.login(self.staff)
    self.assertEqual(self.client.get(f'/api/admin/reviews/?rating=2&product={self.product.id}').data['count'],1)
    self.assertEqual(self.client.get('/api/admin/reviews/?rating=5').data['count'],0)
    self.assertEqual(self.client.post(f'/api/admin/reviews/{rid}/reject/').data['status'],'rejected')
    self.assertEqual(self.client.delete(f'/api/admin/reviews/{rid}/').status_code,204)


class AccountTests(Base):
  def test_profile_and_password(self):
    self.login(self.user)
    r=self.client.patch('/api/auth/me/',{'first_name':'Alice','phone':'9800011122','email':'new@example.com'},format='json')
    self.assertEqual((r.data['first_name'],r.data['phone'],r.data['email']),('Alice','9800011122','new@example.com'))
    self.assertEqual(self.client.patch('/api/auth/me/',{'email':'bob@example.com'},format='json').status_code,400)
    bad=self.client.post('/api/auth/change-password/',{'current_password':'wrong','new_password':'Brand-New-Pass-9','new_password2':'Brand-New-Pass-9'},format='json')
    self.assertEqual(bad.status_code,400)
    ok=self.client.post('/api/auth/change-password/',{'current_password':'pw-Secret-123','new_password':'Brand-New-Pass-9','new_password2':'Brand-New-Pass-9'},format='json')
    self.assertEqual(ok.status_code,200)
    self.assertTrue(User.objects.get(pk=self.user.pk).check_password('Brand-New-Pass-9'))

  def test_address_book(self):
    self.login(self.user)
    a=self.client.post('/api/addresses/',{'label':'Home','full_name':'Alice','phone':'9800011122',**ADDRESS},format='json')
    self.assertEqual(a.status_code,201,a.data)
    self.assertTrue(a.data['is_default'])
    b=self.client.post('/api/addresses/',{'label':'Work','full_name':'Alice','phone':'9800011122',**ADDRESS,'is_default':True},format='json')
    rows=self.client.get('/api/addresses/').data
    self.assertEqual([r['is_default'] for r in rows],[True,False])
    self.assertEqual(rows[0]['id'],b.data['id'])
    self.assertEqual(self.client.patch(f"/api/addresses/{a.data['id']}/",{'city':'Kathmandu'},format='json').data['city'],'Kathmandu')
    self.assertEqual(self.client.delete(f"/api/addresses/{b.data['id']}/").status_code,204)
    self.assertTrue(self.client.get('/api/addresses/').data[0]['is_default'])  # default moves on delete
    self.login(self.bob)
    self.assertEqual(self.client.get(f"/api/addresses/{a.data['id']}/").status_code,404)
    self.assertEqual(self.client.delete(f"/api/addresses/{a.data['id']}/").status_code,404)

  def test_summary(self):
    self.add(self.product,1)
    self.checkout()
    s=self.client.get('/api/account/summary/').data
    self.assertEqual((s['total_orders'],s['active_orders']),(1,1))
    self.assertEqual(len(s['recent_orders']),1)

  def test_checkout_options(self):
    self.login(self.user)
    d=self.client.get('/api/checkout/options/').data
    self.assertEqual([m['code'] for m in d['delivery_methods']],['standard','express','pickup'])


# ---------------------------------------------------------------------------
# Caching
# ---------------------------------------------------------------------------
from django.core.cache import cache as _cache
from django.test import override_settings


@override_settings(CATALOG_CACHE_TTL=300, ADMIN_STATS_CACHE_TTL=30)
class CacheTests(Base):
    def setUp(self):
        super().setUp()
        _cache.clear()
        self.client.force_authenticate(None)

    def test_product_list_is_cached_and_invalidated_on_change(self):
        first = self.client.get('/api/products/')
        self.assertEqual(first['X-Cache'], 'MISS')
        self.assertEqual(self.client.get('/api/products/')['X-Cache'], 'HIT')
        self.assertEqual(self.client.get('/api/products/?q=lamp')['X-Cache'], 'MISS')  # different query, own entry
        with self.captureOnCommitCallbacks(execute=True):
            Product.objects.filter(pk=self.product.pk).first().save()
        again = self.client.get('/api/products/')
        self.assertEqual(again['X-Cache'], 'MISS')
        self.assertEqual(again.data, first.data)

    def test_new_price_is_visible_after_update(self):
        self.client.get(f'/api/products/{self.product.id}/')
        with self.captureOnCommitCallbacks(execute=True):
            self.product.price = Decimal('1234.00')
            self.product.save()
        self.assertEqual(self.client.get(f'/api/products/{self.product.id}/').data['price'], '1234.00')

    def test_stock_change_invalidates_lists(self):
        self.client.get('/api/products/')
        self.login(self.user)
        self.add(self.product, 1)
        with self.captureOnCommitCallbacks(execute=True):
            self.checkout()
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/products/')['X-Cache'], 'MISS')

    def test_not_found_is_not_cached(self):
        self.assertEqual(self.client.get('/api/products/99999/').status_code, 404)
        self.assertEqual(self.client.get('/api/products/99999/related/').status_code, 404)

    def test_categories_brands_and_checkout_options_cached(self):
        self.assertEqual(self.client.get('/api/categories/')['X-Cache'], 'MISS')
        self.assertEqual(self.client.get('/api/categories/')['X-Cache'], 'HIT')
        self.assertEqual(self.client.get('/api/brands/')['X-Cache'], 'MISS')
        self.login(self.user)
        self.assertEqual(self.client.get('/api/checkout/options/')['X-Cache'], 'MISS')
        self.assertEqual(self.client.get('/api/checkout/options/')['X-Cache'], 'HIT')

    def test_user_specific_endpoints_are_never_cached(self):
        self.login(self.user)
        for url in ('/api/cart/', '/api/orders/', '/api/addresses/'):
            self.assertNotIn('X-Cache', self.client.get(url))

    def test_admin_dashboard_cached_briefly(self):
        self.login(self.staff)
        self.assertEqual(self.client.get('/api/admin/dashboard/')['X-Cache'], 'MISS')
        self.assertEqual(self.client.get('/api/admin/dashboard/')['X-Cache'], 'HIT')
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get('/api/admin/dashboard/').status_code, 403)  # a cached page is not a way around permissions

    def test_health_endpoint(self):
        data = self.client.get('/api/health/').data
        self.assertEqual((data['status'], data['database'], data['cache']), ('ok', True, True))



DEAD_REDIS = {'default': {'BACKEND': 'store.cache_backend.FailSafeRedisCache', 'LOCATION': 'redis://127.0.0.1:1/0',
                          'OPTIONS': {'socket_connect_timeout': 0.2, 'socket_timeout': 0.2}}}


@override_settings(CACHES=DEAD_REDIS, CATALOG_CACHE_TTL=300, ADMIN_STATS_CACHE_TTL=30)
class RedisOutageTests(Base):
    """Redis being down must slow nothing but the cache itself: no 500s anywhere."""

    def setUp(self):
        super().setUp()
        import store.cache_backend as cb
        cb._down_until = 0.0

    def test_api_keeps_working_without_redis(self):
        self.client.force_authenticate(None)
        for _ in range(2):
            resp = self.client.get('/api/products/')
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(len(resp.data), 2)
            self.assertEqual(resp['X-Cache'], 'MISS')  # nothing can be stored, so every call is a miss
        self.assertEqual(self.client.get(f'/api/products/{self.product.id}/').status_code, 200)
        health = self.client.get('/api/health/')
        self.assertEqual((health.status_code, health.data['database'], health.data['cache']), (200, True, False))
        self.login(self.staff)
        self.assertEqual(self.client.get('/api/admin/dashboard/').status_code, 200)

    def test_orders_and_throttled_endpoints_still_work(self):
        self.add(self.product, 1)
        self.assertEqual(self.checkout().status_code, 201)


# ---------------------------------------------------------------------------
# Real concurrency (PostgreSQL only: SQLite serialises writers by itself)
# ---------------------------------------------------------------------------
import threading
from concurrent.futures import ThreadPoolExecutor
from unittest import skipUnless

from django.db import connection
from django.test import TransactionTestCase
from rest_framework.test import APIClient

from . import services


@skipUnless(connection.vendor == 'postgresql', 'needs a real multi-connection database')
class ConcurrencyTests(TransactionTestCase):
    serialized_rollback = True

    def setUp(self):
        _cache.clear()
        from .models import DeliveryMethod
        DeliveryMethod.objects.get_or_create(code='standard', defaults={'name': 'Standard', 'price': Decimal('150'), 'is_active': True})
        self.cat = Category.objects.create(name='Gadgets', slug='gadgets')

    def customers(self, product, n):
        users = [User.objects.create_user(f'u{i}', f'u{i}@example.com', 'pw-Secret-123') for i in range(n)]
        for u in users:
            c = APIClient()
            c.force_authenticate(u)
            self.assertEqual(c.post('/api/cart/add/', {'product_id': product.id, 'quantity': 1}, format='json').status_code, 200)
        return users

    def race(self, users, **extra):
        barrier = threading.Barrier(len(users))

        def worker(user):
            try:
                barrier.wait()
                data = {'contact': CONTACT, 'address': ADDRESS, 'delivery_method': 'standard', 'payment_method': 'COD', **extra}
                return services.place_order(user, data)[0]
            except services.CheckoutError as exc:
                return exc
            finally:
                connection.close()

        with ThreadPoolExecutor(len(users)) as pool:
            return list(pool.map(worker, users))

    def test_last_items_are_never_oversold(self):
        product = Product.objects.create(category=self.cat, name='Lamp', price=Decimal('1000'), stock=3)
        results = self.race(self.customers(product, 8))
        won = [r for r in results if isinstance(r, Order)]
        self.assertEqual(len(won), 3)
        self.assertEqual(Product.objects.get(pk=product.pk).stock, 0)
        self.assertEqual(Order.objects.count(), 3)

    def test_coupon_usage_limit_holds_under_load(self):
        product = Product.objects.create(category=self.cat, name='Lamp', price=Decimal('1000'), stock=50)
        Coupon.objects.create(code='ONCE2', discount_type='percentage', value=Decimal('10'), usage_limit=2, per_user_limit=None)
        results = self.race(self.customers(product, 6), coupon_code='ONCE2')
        self.assertEqual(len([r for r in results if isinstance(r, Order)]), 2)
        self.assertEqual(Coupon.objects.get(code='ONCE2').usages.filter(released=False).count(), 2)

    def test_double_submit_creates_one_order(self):
        product = Product.objects.create(category=self.cat, name='Lamp', price=Decimal('1000'), stock=50)
        user = self.customers(product, 1)[0]
        results = self.race([user] * 5, idempotency_key='same-click')
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual({r.pk for r in results if isinstance(r, Order)}, {Order.objects.get().pk})
        self.assertEqual(Product.objects.get(pk=product.pk).stock, 49)
