"""Policy search for the support agent (retrieval-augmented answers) without a vector database.

Documents live in assistant/knowledge/*.md and are split into sections. Search uses BM25 ranking, so the
agent quotes real store policy instead of guessing. Delivery options are read live from the database.
"""
import math
import re
from functools import lru_cache
from pathlib import Path

from django.conf import settings

KNOWLEDGE_DIR = Path(__file__).parent / 'knowledge'
WORD = re.compile(r"[a-z0-9']+")
STOP = {'have', 'has', 'ask', 'long', 'does', 'get', 'there', 'about', 'please', 'tell', 'the', 'a', 'an', 'is', 'are', 'to', 'of', 'and', 'or', 'in', 'on', 'for', 'my', 'i', 'it', 'can', 'do', 'how', 'what', 'me', 'be', 'if', 'you', 'we', 'with', 'that', 'this'}


def tokens(text):
    return [w.rstrip('s') if len(w) > 3 else w for w in WORD.findall(text.lower()) if w not in STOP]


@lru_cache(maxsize=1)
def _static_chunks():
    chunks = []
    for path in sorted(KNOWLEDGE_DIR.glob('*.md')):
        text = path.read_text(encoding='utf-8').replace('{store}', settings.STORE_NAME).replace('{refund_days}', str(settings.REFUND_WINDOW_DAYS)).replace('{damaged_days}', str(settings.REFUND_DAMAGED_WINDOW_DAYS))
        title = path.stem.replace('_', ' ').title()
        for section in re.split(r'\n(?=## )', text):
            section = section.strip()
            if section:
                chunks.append({'source': title, 'text': section})
    return chunks


def _delivery_chunk():
    from store.models import DeliveryMethod
    lines = []
    for m in DeliveryMethod.objects.filter(is_active=True):
        free = f' Free when the order reaches Rs. {m.free_over:.0f}.' if m.free_over else ''
        lines.append(f'- {m.name}: Rs. {m.price:.0f}, about {m.estimated_days or "a few"} days.{free}')
    if not lines:
        return []
    return [{'source': 'Delivery options', 'text': '## Delivery options and shipping charges\n' + '\n'.join(lines)}]


def search(query, k=3):
    chunks = _static_chunks() + _delivery_chunk()
    q = tokens(query)
    if not q:
        return []
    docs = [tokens(c['text'] + ' ' + (c['text'].split('\n')[0] + ' ') * 2 + c['source']) for c in chunks]  # headings count extra
    avg = sum(len(d) for d in docs) / max(len(docs), 1)
    scored = []
    for chunk, doc in zip(chunks, docs):
        score = 0.0
        for term in set(q):
            df = sum(1 for d in docs if term in d)
            if not df:
                continue
            idf = math.log(1 + (len(docs) - df + 0.5) / (df + 0.5))
            tf = doc.count(term)
            score += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * len(doc) / avg))
        if score > 0:
            scored.append((score, chunk))
    scored.sort(key=lambda s: -s[0])
    return [c for _, c in scored[:k]]
