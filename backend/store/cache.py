"""Redis-backed caching for frequently read data.

Design rules:
  * The cache is an optimisation, never a dependency. If Redis is down every helper behaves as a cache miss.
  * Catalogue data (products, categories, brands, delivery options) is keyed by a *version* token. Any change
    to that data bumps the token after the database commit, so old entries are simply never read again.
  * Nothing user specific (cart, orders, addresses, reviews with "my review") is cached here.
"""
import hashlib
import uuid

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from rest_framework.response import Response

VERSION_KEY = 'catalog:version'


def catalog_version():
    version = cache.get(VERSION_KEY)
    if not version:
        cache.add(VERSION_KEY, uuid.uuid4().hex, None)
        version = cache.get(VERSION_KEY) or uuid.uuid4().hex
    return version


def bump_catalog():
    """Invalidate every cached catalogue response."""
    cache.set(VERSION_KEY, uuid.uuid4().hex, None)


def bump_catalog_after_commit():
    """Use this inside transactions: the bump must happen after the new data is visible to other requests."""
    transaction.on_commit(bump_catalog)


def cached_response(request, builder, ttl=None, namespace='catalog'):
    """Return Response(builder()) using the cache.

    `builder` returns the payload, or None for "not found" (a 404 is returned and nothing is cached).
    The X-Cache header says HIT or MISS, which makes the behaviour easy to see in the browser dev tools.
    """
    ttl = settings.CATALOG_CACHE_TTL if ttl is None else ttl
    if ttl <= 0:
        data = builder()
        return Response(data) if data is not None else Response({'error': 'not found'}, status=404)
    raw = f'{request.build_absolute_uri()}'  # includes host, scheme and query string (image URLs are absolute)
    key = f'{namespace}:{catalog_version()}:{hashlib.sha1(raw.encode()).hexdigest()}'
    data = cache.get(key)
    hit = data is not None
    if not hit:
        data = builder()
        if data is None:
            return Response({'error': 'not found'}, status=404)
        cache.set(key, data, ttl)
    response = Response(data)
    response['X-Cache'] = 'HIT' if hit else 'MISS'
    return response
