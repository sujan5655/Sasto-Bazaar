"""Data migration: bring existing rows up to the new commerce schema without losing anything."""
from decimal import Decimal

from django.db import migrations

STARTING_STOCK = 100  # existing products had no stock tracking; start them at a sellable level


def forwards(apps, schema_editor):
    Product = apps.get_model('store', 'Product')
    StockMovement = apps.get_model('store', 'StockMovement')
    Order = apps.get_model('store', 'Order')
    OrderItem = apps.get_model('store', 'OrderItem')
    OrderStatusHistory = apps.get_model('store', 'OrderStatusHistory')
    DeliveryMethod = apps.get_model('store', 'DeliveryMethod')

    for product in Product.objects.filter(stock=0):
        product.stock = STARTING_STOCK
        product.save(update_fields=['stock'])
        StockMovement.objects.create(
            product=product, change=STARTING_STOCK, quantity_after=STARTING_STOCK,
            reason='initial', note='Opening stock set when inventory tracking was introduced',
        )

    for order in Order.objects.all():
        order.order_number = f"MC-{order.created_at:%Y%m%d}-{order.id:06d}"
        order.subtotal = order.total_price
        order.delivery_method_name = 'Legacy order'
        order.save(update_fields=['order_number', 'subtotal', 'delivery_method_name'])
        OrderStatusHistory.objects.create(
            order=order, status=order.status, note='Order imported', created_at=order.created_at,
        )

    for item in OrderItem.objects.select_related('product'):
        if item.product_id:
            item.product_name = item.product.name
            item.product_image = item.product.image.name if item.product.image else ''
            item.save(update_fields=['product_name', 'product_image'])

    if not DeliveryMethod.objects.exists():
        DeliveryMethod.objects.bulk_create([
            DeliveryMethod(code='standard', name='Standard delivery', description='Delivered in 3-5 business days',
                           price=Decimal('150.00'), free_over=Decimal('5000.00'), estimated_days='3-5 days', sort_order=1),
            DeliveryMethod(code='express', name='Express delivery', description='Delivered in 1-2 business days',
                           price=Decimal('350.00'), free_over=None, estimated_days='1-2 days', sort_order=2),
            DeliveryMethod(code='pickup', name='Store pickup', description='Collect from our store - no charge',
                           price=Decimal('0.00'), free_over=None, estimated_days='Same day', sort_order=3),
        ])


class Migration(migrations.Migration):
    dependencies = [('store', '0004_commerce_features')]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
