"""Staff-only monitoring of the support agents."""
from django.db.models import Count, Max, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from store.admin_views import AdminPagination
from store.permissions import IsStoreAdmin

from .models import SupportConversation, SupportRequest


def _request_row(r):
    return {'id': r.id, 'order_number': r.order.order_number, 'customer': r.user.username, 'kind': r.kind, 'status': r.status,
            'decided_by': r.decided_by, 'reason': r.reason, 'decision_note': r.decision_note,
            'created_at': r.created_at, 'decided_at': r.decided_at, 'conversation': r.conversation_id}


@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def overview(request):
    today = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
    reqs = SupportRequest.objects
    return Response({
        'conversations': SupportConversation.objects.count(),
        'conversations_today': SupportConversation.objects.filter(updated_at__gte=today).count(),
        'requests': reqs.count(),
        'approved': reqs.filter(status=SupportRequest.APPROVED).count(),
        'denied': reqs.filter(status=SupportRequest.DENIED).count(),
        'pending': reqs.filter(status=SupportRequest.PENDING).count(),
        'refunds': reqs.filter(kind=SupportRequest.REFUND).count(),
        'cancellations': reqs.filter(kind=SupportRequest.CANCELLATION).count(),
    })


@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def conversations(request):
    qs = (SupportConversation.objects.select_related('user', 'order')
          .annotate(message_total=Count('messages', distinct=True), last_at=Max('messages__created_at'),
                    manager_logs=Count('logs', filter=Q(logs__event_type='manager'), distinct=True),
                    risk_logs=Count('logs', filter=Q(logs__event_type='risk'), distinct=True),
                    request_total=Count('requests', distinct=True))
          .order_by('-updated_at', '-id'))
    q = request.query_params.get('q', '').strip()
    if q:
        qs = qs.filter(Q(order__order_number__icontains=q) | Q(user__username__icontains=q) | Q(user__email__icontains=q))
    if request.query_params.get('escalated') == '1':
        qs = qs.filter(request_total__gt=0)
    paginator = AdminPagination()
    page = paginator.paginate_queryset(qs, request)
    rows = []
    for c in page:
        last = c.messages.order_by('-id').first()
        rows.append({'id': c.id, 'customer': c.user.username, 'customer_name': c.user.get_full_name(), 'order_number': c.order.order_number,
                     'order_status': c.order.status, 'messages': c.message_total, 'last_message': last.content[:140] if last else '',
                     'manager_involved': c.manager_logs > 0, 'risk_assessed': c.risk_logs > 0, 'requests': c.request_total,
                     'updated_at': c.updated_at, 'created_at': c.created_at})
    return paginator.get_paginated_response(rows)


@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def conversation_detail(request, pk):
    conv = get_object_or_404(SupportConversation.objects.select_related('user', 'order'), pk=pk)
    after = request.query_params.get('after', '')
    logs = conv.logs.all()
    if after.isdigit():
        logs = logs.filter(id__gt=int(after))
    return Response({
        'id': conv.id, 'customer': conv.user.username, 'customer_name': conv.user.get_full_name(), 'customer_email': conv.user.email,
        'order_number': conv.order.order_number, 'order_status': conv.order.status, 'payment_status': conv.order.payment_status,
        'messages': [{'id': m.id, 'role': m.role, 'content': m.content, 'created_at': m.created_at} for m in conv.messages.all()],
        'logs': [{'id': l.id, 'event_type': l.event_type, 'message': l.message, 'created_at': l.created_at} for l in logs[:300]],
        'requests': [_request_row(r) for r in conv.requests.select_related('order', 'user')],
    })


@api_view(['GET'])
@permission_classes([IsStoreAdmin])
def requests_list(request):
    qs = SupportRequest.objects.select_related('order', 'user')
    for field in ('status', 'kind'):
        value = request.query_params.get(field)
        if value:
            qs = qs.filter(**{field: value})
    paginator = AdminPagination()
    page = paginator.paginate_queryset(qs, request)
    return paginator.get_paginated_response([_request_row(r) for r in page])
