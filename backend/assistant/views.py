from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from store.models import Order

from . import agents, recommend
from .models import SupportConversation

MAX_LEN = 1000


def _clean_turns(data):
    """Validate the chat history sent by the shop widget: roles, length and count are all bounded."""
    raw = data.get('messages')
    if raw is None and data.get('message'):
        raw = [{'role': 'user', 'content': data['message']}]
    if not isinstance(raw, list) or not raw:
        return None
    turns = []
    for item in raw[-recommend.HISTORY_TURNS:]:
        if isinstance(item, dict) and item.get('role') in ('user', 'assistant') and isinstance(item.get('content'), str):
            text = item['content'].strip()[:MAX_LEN]
            if text:
                turns.append({'role': item['role'], 'content': text})
    return turns if turns and turns[-1]['role'] == 'user' else None


class RecommendThrottle(ScopedRateThrottle):
    scope = 'assistant_recommend'


class ChatThrottle(ScopedRateThrottle):
    scope = 'assistant_chat'


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([RecommendThrottle])
def recommend_products(request):
    turns = _clean_turns(request.data if isinstance(request.data, dict) else {})
    if turns is None:
        return Response({'error': 'Send a message to the assistant.'}, status=400)
    return Response(recommend.recommend(turns, request))


def _conversation(request, order_number):
    order = get_object_or_404(Order, order_number=order_number, user=request.user)  # someone else's order is a 404
    conv, _ = SupportConversation.objects.get_or_create(user=request.user, order=order)
    return conv


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([ChatThrottle])
def order_chat(request, order_number):
    conv = _conversation(request, order_number)
    if request.method == 'GET':
        msgs = conv.messages.order_by('-id')[:50]
        return Response({'messages': [{'id': m.id, 'role': m.role, 'content': m.content, 'created_at': m.created_at} for m in reversed(list(msgs))]})
    text = request.data.get('message') if isinstance(request.data, dict) else None
    if not isinstance(text, str) or not text.strip():
        return Response({'error': 'Write a message first.'}, status=400)
    if len(text) > MAX_LEN:
        return Response({'error': f'Messages can be at most {MAX_LEN} characters.'}, status=400)
    reply = agents.handle_customer_message(conv, text.strip())
    conv.order.refresh_from_db()
    return Response({'reply': reply, 'order_status': conv.order.status, 'payment_status': conv.order.payment_status})
