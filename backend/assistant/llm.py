"""Minimal Groq (OpenAI-compatible) chat client built on the standard library: no extra dependency."""
import json
import urllib.error
import urllib.request

from django.conf import settings


class LLMUnavailable(Exception):
    """The language model could not be reached or refused the request."""


class GroqClient:
    def __init__(self, api_key, model, base_url, timeout):
        self.api_key, self.model, self.base_url, self.timeout = api_key, model, base_url.rstrip('/'), timeout

    def chat(self, messages, tools=None, max_tokens=700, temperature=0.3):
        """Returns the assistant message dict: {'content': str|None, 'tool_calls': [...]}."""
        body = {'model': self.model, 'messages': messages, 'max_tokens': max_tokens, 'temperature': temperature}
        if tools:
            body.update(tools=tools, tool_choice='auto')
        req = urllib.request.Request(
            f'{self.base_url}/chat/completions', data=json.dumps(body).encode(),
            headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {self.api_key}',
                     'User-Agent': 'sasto-bazaar-assistant/1.0'}, method='POST')
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                data = json.loads(resp.read().decode())
            return data['choices'][0]['message']
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode(errors='ignore')[:200]
            raise LLMUnavailable(f'AI service returned {exc.code}: {detail}') from exc
        except (urllib.error.URLError, TimeoutError, OSError, KeyError, IndexError, ValueError) as exc:
            raise LLMUnavailable(f'AI service unavailable: {exc}') from exc


def get_client():
    """The configured client, or None when GROQ_API_KEY is not set (features then degrade gracefully)."""
    if not settings.GROQ_API_KEY:
        return None
    return GroqClient(settings.GROQ_API_KEY, settings.GROQ_MODEL, settings.GROQ_BASE_URL, settings.GROQ_TIMEOUT)
