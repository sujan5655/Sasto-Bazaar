from django.conf import settings
from django.core.management.base import BaseCommand

from assistant.llm import LLMUnavailable, get_client


class Command(BaseCommand):
    help = 'Sends one tiny request to the AI service and prints the real result or error.'

    def handle(self, *args, **options):
        client = get_client()
        if client is None:
            self.stdout.write(self.style.ERROR('GROQ_API_KEY is empty. Put it in the .env file next to manage.py and restart.'))
            return
        self.stdout.write(f'Model: {settings.GROQ_MODEL}   Endpoint: {settings.GROQ_BASE_URL}   Key: {settings.GROQ_API_KEY[:6]}...')
        try:
            reply = client.chat([{'role': 'user', 'content': 'Reply with the single word: ready'}], max_tokens=10)
            self.stdout.write(self.style.SUCCESS(f'OK. The model answered: {reply.get("content")!r}'))
        except LLMUnavailable as exc:
            self.stdout.write(self.style.ERROR(f'FAILED: {exc}'))
