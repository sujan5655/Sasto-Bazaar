"""Tools the agents may call. Every tool is scoped to the authenticated customer's own data: the model can
never choose a user or an order, so a customer cannot read someone else's information through the assistant."""
from datetime import timedelta

from django.conf import settings
from django.db.models import Count, Q
from django.utils import timezone

from store.models import Order

from . import knowledge
from .models import SupportRequest


def _delivered_at(order):
    entry = order.history.filter(status=Order.DELIVERED).order_by('-created_at').first()
    return entry.created_at if entry else None


def refund_eligibility(order):
    """(eligible, reason). Enforced in code, not left to the language model."""
    if order.status != Order.DELIVERED:
        return False, f'Only delivered orders can be refunded. This order is {order.get_status_display().lower()}.'
    delivered = _delivered_at(order) or order.updated_at
    if timezone.now() - delivered > timedelta(days=settings.REFUND_DAMAGED_WINDOW_DAYS):
        return False, f'The {settings.REFUND_DAMAGED_WINDOW_DAYS}-day limit after delivery has passed, so this order can no longer be refunded.'
    if order.payment_status == Order.PAY_REFUNDED:
        return False, 'This order has already been refunded.'
    return True, ''


def cancellation_eligibility(order):
    if order.can_customer_cancel:
        return True, ''
    return False, f'Orders can only be cancelled while pending or confirmed. This order is {order.get_status_display().lower()}.'


def get_order_details(order):
    delivered = _delivered_at(order)
    can_refund, refund_reason = refund_eligibility(order)
    return {
        'order_number': order.order_number,
        'status': order.get_status_display(),
        'payment_method': 'Cash on Delivery',
        'payment_status': order.get_payment_status_display(),
        'placed_on': order.created_at.strftime('%d %b %Y'),
        'days_since_order': (timezone.now() - order.created_at).days,
        'delivery_method': order.delivery_method_name,
        'items': [{'name': i.product_name, 'variant': i.variant_name, 'quantity': i.quantity, 'unit_price': str(i.price)} for i in order.items.all()],
        'subtotal': str(order.subtotal), 'shipping': str(order.shipping_charge), 'discount': str(order.discount_amount), 'total': str(order.total_price),
        'ship_to': f'{order.shipping_address}, {order.shipping_city}',
        'timeline': [{'status': h.get_status_display(), 'on': h.created_at.strftime('%d %b %Y %H:%M'), 'note': h.note} for h in order.history.all()],
        'delivered_on': delivered.strftime('%d %b %Y') if delivered else None,
        'customer_can_cancel_now': order.can_customer_cancel,
        'days_since_delivery': (timezone.now() - delivered).days if delivered else None,
        'standard_refund_window_days': settings.REFUND_WINDOW_DAYS,
        'damaged_item_refund_window_days': settings.REFUND_DAMAGED_WINDOW_DAYS,
        'eligible_for_refund_now': can_refund,
        'refund_note': refund_reason,
    }


def get_support_request_history(user):
    rows = SupportRequest.objects.filter(user=user).select_related('order')[:10]
    return {'requests': [{'order': r.order.order_number, 'type': r.kind, 'status': r.status, 'reason': r.reason[:120],
                          'on': r.created_at.strftime('%d %b %Y')} for r in rows]}


def search_knowledge_base(query):
    hits = knowledge.search(str(query)[:200])
    if not hits:
        return {'result': 'No matching store policy was found. Do not guess; offer to escalate if it concerns a refund or cancellation.'}
    return {'result': '\n\n'.join(f"[{h['source']}]\n{h['text']}" for h in hits)}


def get_customer_risk_profile(user):
    since = timezone.now() - timedelta(days=90)
    orders = Order.objects.filter(user=user)
    reqs = SupportRequest.objects.filter(user=user)
    total_orders = orders.count()
    cancelled = orders.filter(status=Order.CANCELLED).count()
    counts = reqs.aggregate(
        total=Count('id'), refunds=Count('id', filter=Q(kind=SupportRequest.REFUND)),
        cancellations=Count('id', filter=Q(kind=SupportRequest.CANCELLATION)),
        recent=Count('id', filter=Q(created_at__gte=since)),
        approved=Count('id', filter=Q(status=SupportRequest.APPROVED)),
        denied=Count('id', filter=Q(status=SupportRequest.DENIED)))
    return {
        'account_age_days': (timezone.now() - user.date_joined).days,
        'total_orders': total_orders, 'cancelled_orders': cancelled,
        'cancelled_order_ratio': round(cancelled / total_orders, 2) if total_orders else 0,
        'support_requests_total': counts['total'], 'refund_requests': counts['refunds'],
        'cancellation_requests': counts['cancellations'], 'requests_last_90_days': counts['recent'],
        'approved': counts['approved'], 'denied': counts['denied'],
        'refund_to_order_ratio': round(counts['refunds'] / total_orders, 2) if total_orders else 0,
    }
