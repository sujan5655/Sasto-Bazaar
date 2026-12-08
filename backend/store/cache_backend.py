"""Redis cache backend that never takes the site down when Redis is unavailable.

Django's stock RedisCache raises on connection errors. Here every operation falls back to "not cached", so
a Redis restart only makes pages slower for a moment. Rate limiting (which also uses the cache) becomes
temporarily permissive instead of returning errors.
"""
import logging
import time

from django.core.cache.backends.redis import RedisCache

log = logging.getLogger(__name__)
RETRY_AFTER = 10  # seconds to leave Redis alone after a failure, so a dead server cannot slow every request
_down_until = 0.0


def _safe(default):
    def decorate(method):
        def wrapper(self, *args, **kwargs):
            global _down_until
            if time.monotonic() < _down_until:
                return default(*args, **kwargs) if callable(default) else default
            try:
                return method(self, *args, **kwargs)
            except Exception as exc:  # redis.exceptions.* and socket errors
                _down_until = time.monotonic() + RETRY_AFTER
                log.warning('Redis cache unavailable (%s). Skipping it for %ss.', exc, RETRY_AFTER)
                return default(*args, **kwargs) if callable(default) else default
        wrapper.__name__ = method.__name__
        return wrapper
    return decorate


class FailSafeRedisCache(RedisCache):
    get = _safe(lambda key, default=None, *a, **k: default)(RedisCache.get)
    get_many = _safe({})(RedisCache.get_many)
    set = _safe(None)(RedisCache.set)
    set_many = _safe([])(RedisCache.set_many)
    add = _safe(False)(RedisCache.add)
    delete = _safe(False)(RedisCache.delete)
    delete_many = _safe(None)(RedisCache.delete_many)
    has_key = _safe(False)(RedisCache.has_key)
    touch = _safe(False)(RedisCache.touch)
    clear = _safe(None)(RedisCache.clear)
    incr = _safe(lambda key, delta=1, *a, **k: (_ for _ in ()).throw(ValueError(f"Key '{key}' not found")))(RedisCache.incr)
