from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .cache import bump_catalog_after_commit
from .models import Brand, Category, DeliveryMethod, Product, ProductImage, ProductVariant, Review

CATALOG_MODELS = (Product, ProductImage, ProductVariant, Category, Brand, DeliveryMethod, Review)


@receiver([post_save, post_delete])
def catalogue_changed(sender, **kwargs):
    if sender in CATALOG_MODELS:
        bump_catalog_after_commit()
