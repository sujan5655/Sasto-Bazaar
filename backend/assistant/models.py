from django.conf import settings
from django.db import models


class SupportConversation(models.Model):
    """One support thread per customer per order (Maya, the support agent)."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='support_conversations', on_delete=models.CASCADE)
    order = models.ForeignKey('store.Order', related_name='support_conversations', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', '-id']
        constraints = [models.UniqueConstraint(fields=['user', 'order'], name='one_support_thread_per_order')]

    def __str__(self):
        return f'Support #{self.id} · {self.order.order_number}'


class SupportMessage(models.Model):
    USER = 'user'
    ASSISTANT = 'assistant'
    conversation = models.ForeignKey(SupportConversation, related_name='messages', on_delete=models.CASCADE)
    role = models.CharField(max_length=10, choices=[(USER, 'User'), (ASSISTANT, 'Assistant')])
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']


class AgentLog(models.Model):
    """Everything the agents did, in order. The admin monitor reads this table (works across processes)."""
    TYPES = [
        ('user_message', 'Customer message'), ('tool_call', 'Tool call'), ('tool_result', 'Tool result'),
        ('manager', 'Manager agent'), ('risk', 'Risk agent'), ('policy', 'Policy check'),
        ('final', 'Final reply'), ('error', 'Error'),
    ]
    conversation = models.ForeignKey(SupportConversation, related_name='logs', on_delete=models.CASCADE)
    event_type = models.CharField(max_length=20, choices=TYPES)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']


class SupportRequest(models.Model):
    """A refund or cancellation the support agent escalated, and what happened to it."""
    REFUND = 'refund'
    CANCELLATION = 'cancellation'
    PENDING = 'pending'
    APPROVED = 'approved'
    DENIED = 'denied'
    DECIDERS = [('ai_manager', 'AI manager'), ('policy', 'Automatic policy check'), ('', 'Awaiting decision')]

    order = models.ForeignKey('store.Order', related_name='support_requests', on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='support_requests', on_delete=models.CASCADE)
    conversation = models.ForeignKey(SupportConversation, related_name='requests', null=True, blank=True, on_delete=models.SET_NULL)
    kind = models.CharField(max_length=14, choices=[(REFUND, 'Refund'), (CANCELLATION, 'Cancellation')])
    reason = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=[(PENDING, 'Pending'), (APPROVED, 'Approved'), (DENIED, 'Denied')], default=PENDING)
    decided_by = models.CharField(max_length=12, choices=DECIDERS, blank=True)
    decision_note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-id']
