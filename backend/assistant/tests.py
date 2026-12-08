import json
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.core.cache import cache
from django.utils import timezone

from store.models import Brand, Order, OrderStatusHistory, Product, StockMovement
from store.tests import Base

from . import knowledge
from .llm import LLMUnavailable
from .models import AgentLog, SupportRequest


def call(name, **args):
    """A scripted model message that asks for one tool."""
    return {'content': None, 'tool_calls': [{'id': f'c-{name}', 'type': 'function', 'function': {'name': name, 'arguments': json.dumps(args)}}]}


def say(text):
    return {'content': text, 'tool_calls': None}


class FakeLLM:
    """Plays back a script and records what the agent sent, so no network is needed."""
    def __init__(self, script):
        self.script, self.sent = list(script), []

    def chat(self, messages, tools=None, max_tokens=700, temperature=0.3):
        self.sent.append(json.loads(json.dumps(messages, default=str)))
        if not self.script:
            raise LLMUnavailable('script exhausted')
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


class AssistantBase(Base):
    def setUp(self):
        super().setUp()
        cache.clear()
        self.add(self.product, 2)
        self.order = Order.objects.get(pk=self.checkout().data['id'])

    def chat(self, llm, text='hello', order=None, user=None):
        self.login(user or self.user)
        with mock.patch('assistant.agents.get_client', return_value=llm):
            return self.client.post(f'/api/assistant/orders/{(order or self.order).order_number}/chat/', {'message': text}, format='json')


class SupportChatTests(AssistantBase):
    def test_requires_login_and_ownership(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(f'/api/assistant/orders/{self.order.order_number}/chat/', {'message': 'hi'}, format='json').status_code, 401)
        resp = self.chat(FakeLLM([say('x')]), user=self.bob)
        self.assertEqual(resp.status_code, 404)  # bob cannot talk about alice's order
        self.assertEqual(AgentLog.objects.count(), 0)

    def test_validation(self):
        self.login(self.user)
        url = f'/api/assistant/orders/{self.order.order_number}/chat/'
        self.assertEqual(self.client.post(url, {'message': '  '}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'message': 'x' * 1001}, format='json').status_code, 400)

    def test_tool_call_feeds_real_order_data_and_history_is_saved(self):
        llm = FakeLLM([call('get_order_details'), say('Your order is pending.')])
        resp = self.chat(llm, 'Where is my order?')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['reply'], 'Your order is pending.')
        tool_msg = [m for m in llm.sent[1] if m['role'] == 'tool'][0]['content']
        self.assertIn(self.order.order_number, tool_msg)
        self.assertIn('Lamp', tool_msg)
        history = self.client.get(f'/api/assistant/orders/{self.order.order_number}/chat/').data['messages']
        self.assertEqual([m['role'] for m in history], ['user', 'assistant'])
        self.assertTrue(AgentLog.objects.filter(event_type='tool_call').exists())

    def test_tools_cannot_reach_other_customers(self):
        """The model can ask for any order id it likes; the tool only ever sees this conversation's order."""
        self.add(self.other, 1, user=self.bob)
        bob_order = Order.objects.get(pk=self.checkout().data['id'])
        llm = FakeLLM([call('get_order_details', order_id=bob_order.id, order_number=bob_order.order_number), say('ok')])
        self.chat(llm)
        tool_msg = [m for m in llm.sent[1] if m['role'] == 'tool'][0]['content']
        self.assertIn(self.order.order_number, tool_msg)
        self.assertNotIn(bob_order.order_number, tool_msg)

    def test_ai_not_configured_and_outage_are_handled(self):
        resp = self.chat(None)
        self.assertEqual(resp.status_code, 200)
        self.assertIn('not switched on', resp.data['reply'])
        resp = self.chat(FakeLLM([LLMUnavailable('down')]))
        self.assertIn('trouble', resp.data['reply'])
        self.assertTrue(AgentLog.objects.filter(event_type='error').exists())

    def test_runaway_tool_loop_stops(self):
        resp = self.chat(FakeLLM([call('get_order_details')] * 20))
        self.assertEqual(resp.status_code, 200)
        self.assertIn('trouble', resp.data['reply'])

    def test_unknown_tool_and_bad_arguments_do_not_crash(self):
        bad = {'content': None, 'tool_calls': [{'id': 'x', 'type': 'function', 'function': {'name': 'drop_database', 'arguments': '{not json'}}]}
        resp = self.chat(FakeLLM([bad, say('Sorry, I cannot do that.')]))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['reply'], 'Sorry, I cannot do that.')


class EscalationTests(AssistantBase):
    def test_approved_cancellation_really_cancels_and_restocks(self):
        stock_before = Product.objects.get(pk=self.product.pk).stock
        llm = FakeLLM([
            call('escalate_to_manager', request_type='cancellation', case_summary='Ordered by mistake'),
            call('record_decision', decision='approve', reason='Genuine, not shipped.'),
            say('Your order has been cancelled.'),
        ])
        resp = self.chat(llm, 'Please cancel my order, I ordered by mistake')
        self.assertEqual(resp.data['order_status'], 'cancelled')
        self.assertEqual(resp.data['reply'], 'Your order has been cancelled.')
        self.assertEqual(llm.script, [])
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.CANCELLED)
        self.assertEqual(self.order.payment_status, Order.PAY_CANCELLED)
        self.assertEqual(Product.objects.get(pk=self.product.pk).stock, stock_before + 2)
        self.assertTrue(StockMovement.objects.filter(order=self.order, reason=StockMovement.CANCEL).exists())
        req = SupportRequest.objects.get()
        self.assertEqual((req.kind, req.status, req.decided_by), ('cancellation', 'approved', 'ai_manager'))
        types = set(AgentLog.objects.values_list('event_type', flat=True))
        self.assertTrue({'manager', 'tool_call', 'final'} <= types)

    def test_denied_cancellation_leaves_order_alone(self):
        llm = FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='x'),
                       call('record_decision', decision='deny', reason='Not convincing.'), say('Sorry, not possible.')])
        self.chat(llm)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.PENDING)
        self.assertEqual(SupportRequest.objects.get().status, 'denied')

    def test_shipped_order_is_denied_by_policy_without_asking_the_model(self):
        Order.objects.filter(pk=self.order.pk).update(status=Order.SHIPPED)
        llm = FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='cancel'), say('It cannot be cancelled.')])
        self.chat(llm)
        self.assertEqual(llm.script, [])  # only the two support turns, no manager call
        req = SupportRequest.objects.get()
        self.assertEqual((req.status, req.decided_by), ('denied', 'policy'))
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.SHIPPED)

    def test_manager_cannot_override_policy(self):
        """Even if the model approves, a cancellation that is no longer allowed is not applied."""
        llm = FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='x'),
                       call('record_decision', decision='approve', reason='ok'), say('done')])
        with mock.patch('assistant.agents.services.change_order_status', side_effect=__import__('store.services', fromlist=['x']).CheckoutError('too late')):
            self.chat(llm)
        req = SupportRequest.objects.get()
        self.assertEqual(req.status, 'denied')
        self.assertIn('could not be applied', req.decision_note)

    def test_duplicate_requests_are_not_created(self):
        llm = FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='x'),
                       call('record_decision', decision='deny', reason='no'), say('Denied.')])
        self.chat(llm)
        # denied requests may be raised again, pending/approved ones may not
        SupportRequest.objects.update(status='pending')
        llm = FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='again'), say('Already with the team.')])
        self.chat(llm)
        self.assertEqual(SupportRequest.objects.count(), 1)

    def test_manager_outage_leaves_request_pending_for_staff(self):
        llm = FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='x'), LLMUnavailable('down'), say('The team will review it.')])
        self.chat(llm)
        self.assertEqual(SupportRequest.objects.get().status, 'pending')
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.PENDING)

    def test_manager_can_consult_risk_agent(self):
        llm = FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='x'),
                       call('assess_fraud_risk'), call('get_customer_risk_profile'), say('Risk Level: LOW'),
                       call('record_decision', decision='approve', reason='Low risk.'), say('Cancelled.')])
        self.chat(llm)
        self.assertEqual(SupportRequest.objects.get().status, 'approved')
        self.assertTrue(AgentLog.objects.filter(event_type='risk').exists())

    def test_refund_only_for_delivered_orders_inside_the_window(self):
        approve = [call('escalate_to_manager', request_type='refund', case_summary='Arrived damaged'),
                   call('record_decision', decision='approve', reason='Damage reported.'), say('Refund approved.')]
        Order.objects.filter(pk=self.order.pk).update(status=Order.DELIVERED, payment_status=Order.PAY_PAID)
        OrderStatusHistory.objects.create(order=self.order, status=Order.DELIVERED, created_at=timezone.now() - timedelta(days=100))
        self.chat(FakeLLM(list(approve[:1]) + [say('Too late.')]))  # beyond the 90-day limit: denied by policy
        self.assertEqual(SupportRequest.objects.get().decided_by, 'policy')
        SupportRequest.objects.all().delete()
        OrderStatusHistory.objects.filter(order=self.order).update(created_at=timezone.now() - timedelta(days=2))
        self.chat(FakeLLM(approve))
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, Order.PAY_REFUNDED)
        self.assertEqual(SupportRequest.objects.get().status, 'approved')


class KnowledgeTests(AssistantBase):
    def test_search_returns_the_right_policy(self):
        top = knowledge.search('how long do I have to ask for a refund')[0]
        self.assertEqual(top['source'], 'Returns And Refunds')
        self.assertIn('30 days', top['text'])
        self.assertIn('Rs. 150', knowledge.search('shipping charge delivery cost')[0]['text'])


class RecommendTests(Base):
    def setUp(self):
        super().setUp()
        cache.clear()
        brand = Brand.objects.create(name='Acme', slug='acme')
        self.lamp = Product.objects.get(name='Lamp')
        self.lamp.description = 'A warm desk lamp for reading'
        self.lamp.features = '- Adjustable arm\n- LED bulb included\n* USB charging port'
        self.lamp.brand = brand
        self.lamp.save()
        self.client.force_authenticate(None)

    def ask(self, text, llm=None):
        with mock.patch('assistant.recommend.get_client', return_value=llm):
            return self.client.post('/api/assistant/recommend/', {'messages': [{'role': 'user', 'content': text}]}, format='json')

    def test_validation(self):
        self.assertEqual(self.client.post('/api/assistant/recommend/', {}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/assistant/recommend/', {'messages': [{'role': 'assistant', 'content': 'hi'}]}, format='json').status_code, 400)

    def test_without_api_key_falls_back_to_real_search(self):
        data = self.ask('a lamp for reading').data
        self.assertFalse(data['ai'])
        card = data['products'][0]
        self.assertEqual(card['name'], 'Lamp')
        self.assertEqual(card['features'], ['Adjustable arm', 'LED bulb included', 'USB charging port'])
        self.assertIn('desk lamp', card['description'])
        self.assertIn('price', card)
        self.assertIn('stock_status', card)

    def test_ai_picks_are_validated_against_the_catalogue(self):
        llm = FakeLLM([call('search_products', query='lamp', max_price=2000),
                       say(json.dumps({'message': 'Try this one.', 'picks': [
                           {'product_id': self.lamp.id, 'reason': 'Adjustable arm suits reading.'},
                           {'product_id': 99999, 'reason': 'invented product'}]}))])
        data = self.ask('I need a reading lamp under 2000', llm).data
        self.assertTrue(data['ai'])
        self.assertEqual([c['id'] for c in data['products']], [self.lamp.id])
        self.assertEqual(data['products'][0]['reason'], 'Adjustable arm suits reading.')
        self.assertEqual(data['products'][0]['price'], '1000.00')  # price comes from the database
        tool_result = json.loads([m for m in llm.sent[1] if m['role'] == 'tool'][0]['content'])
        self.assertEqual(tool_result['products'][0]['features'][0], 'Adjustable arm')

    def test_product_the_model_never_searched_for_is_dropped(self):
        llm = FakeLLM([call('search_products', query='lamp'), say(json.dumps({'message': 'm', 'picks': [{'product_id': self.other.id, 'reason': 'x'}]}))])
        self.assertEqual(self.ask('lamp', llm).data['products'], [])

    def test_plain_text_answer_and_outage(self):
        data = self.ask('hello', FakeLLM([say('What are you shopping for?')])).data
        self.assertEqual(data['message'], 'What are you shopping for?')
        self.assertEqual(data['products'], [])
        data = self.ask('lamp', FakeLLM([LLMUnavailable('down')])).data
        self.assertFalse(data['ai'])
        self.assertEqual(data['products'][0]['name'], 'Lamp')

    def test_budget_filter_and_in_stock_first(self):
        from .recommend import search_products
        Product.objects.filter(pk=self.other.pk).update(stock=0)
        self.assertEqual([p.name for p in search_products('', max_price=600)], ['Fan'])
        self.assertEqual([p.name for p in search_products('', min_price=600)], ['Lamp'])
        self.assertEqual([p.name for p in search_products('')], ['Lamp', 'Fan'])  # in stock first


class AdminMonitorTests(AssistantBase):
    def test_staff_only_and_contents(self):
        self.chat(FakeLLM([call('escalate_to_manager', request_type='cancellation', case_summary='x'),
                           call('record_decision', decision='deny', reason='no'), say('Denied.')]))
        self.login(self.user)
        for url in ('overview/', 'conversations/', 'conversations/1/', 'requests/'):
            self.assertEqual(self.client.get('/api/admin/assistant/' + url).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/admin/assistant/overview/').status_code, 401)
        self.login(self.staff)
        ov = self.client.get('/api/admin/assistant/overview/').data
        self.assertEqual((ov['conversations'], ov['denied'], ov['requests']), (1, 1, 1))
        rows = self.client.get('/api/admin/assistant/conversations/').data['results']
        self.assertTrue(rows[0]['manager_involved'])
        detail = self.client.get(f"/api/admin/assistant/conversations/{rows[0]['id']}/").data
        self.assertEqual(detail['requests'][0]['status'], 'denied')
        last = detail['logs'][-1]['id']
        self.assertEqual(self.client.get(f"/api/admin/assistant/conversations/{rows[0]['id']}/?after={last}").data['logs'], [])
        self.assertEqual(self.client.get('/api/admin/assistant/requests/?status=approved').data['count'], 0)


class ProductFeatureTests(Base):
    def test_features_in_api_and_related_products(self):
        self.product.features = 'One\n\n- Two'
        self.product.save()
        self.assertEqual(self.client.get(f'/api/products/{self.product.id}/').data['features'], ['One', 'Two'])
        related = self.client.get(f'/api/products/{self.product.id}/related/').data
        self.assertEqual([p['name'] for p in related], ['Fan'])
        self.assertEqual(self.client.get('/api/products/9999/related/').status_code, 404)

    def test_admin_can_set_features(self):
        self.login(self.staff)
        resp = self.client.patch(f'/api/admin/products/{self.product.id}/', {'features': 'Fast\nQuiet'}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(Product.objects.get(pk=self.product.pk).feature_list, ['Fast', 'Quiet'])


class ShoppingPolicyTests(Base):
    def test_policy_question_is_answered_from_store_policy(self):
        cache.clear()
        llm = FakeLLM([call('search_store_policies', query='refund window'),
                       say(json.dumps({'message': 'Refunds are possible within 30 days of delivery.', 'picks': []}))])
        with mock.patch('assistant.recommend.get_client', return_value=llm):
            data = self.client.post('/api/assistant/recommend/', {'messages': [{'role': 'user', 'content': 'what is your refund policy?'}]}, format='json').data
        tool_msg = [m for m in llm.sent[1] if m['role'] == 'tool'][0]['content']
        self.assertIn('30 days', tool_msg)
        self.assertEqual(data['products'], [])
        self.assertIn('30 days', data['message'])
