"""Validators for intent-led content (owner extension of C6): the answer-first summary, the outline, the FAQ and the
title / description rewrites must neither stuff keywords nor invent facts.

    reject_keyword_stuffing(text, queries, name, *, short=False, protected=())
        every target query within the keyword_density caps (once in a short field, ~1 per 100 words in body copy), no
        repeated keyword list, no term above MAX_TERM_DENSITY_PCT
    reject_invented_facts(text, corpus, name, *, allowed_numbers=())
        every number (prices and currency amounts included) must be in the page evidence (number_grounding), every
        spec-like measurement (12 cm, 3 kg, 100% cotton) and every marketing claim (best-selling, award-winning,
        guaranteed, free shipping, handmade, ...) must be stated in the page evidence too; `[VERIFY: ...]` is allowed
    validate_intent_content(units, corpus, queries, *, protected=(), allowed_numbers=())
        both validators over (label, text, short) units; raises ValueError with the first problem, which the
        ValidatedSkillWriter repair loop sends back to the model

Pure functions over plain values: no page context (content_validation sits below seo_check_framework).
"""

from __future__ import annotations

import re

from seo_agents.seo_optimization.content_validation import keyword_density, number_grounding

SPEC_MEASUREMENT = re.compile(r'(?<![\w.])\d[\d,]*(?:\.\d+)?\s?(?:mm|cm|km|inch(?:es)?|ft|kg|lbs?|oz|ml|litres?|liters?|kw|mah|'
                              r'gb|tb|hz|%\s+[a-z]+)\b', re.I)
CLAIM_TERMS = ('best-selling', 'bestselling', 'best seller', 'award-winning', 'award winning', 'guaranteed', 'guarantee',
               'free shipping', 'free delivery', 'free returns', 'handmade', 'hand-made', 'organic', 'certified',
               'eco-friendly', 'lifetime warranty', 'warranty', 'number one', '#1', 'cheapest', 'lowest price',
               'clinically proven', 'patented', 'ships today')


def reject_keyword_stuffing(text, queries, name, *, short=False, protected=()):
    """Each query obeys keyword_density's caps in `text` (see the module docstring)."""
    for query in dict.fromkeys(q for q in queries if q):
        keyword_density.no_stuffing(text, query, name=name, short=short, protected=protected)


def claims_in(text):
    """The CLAIM_TERMS `text` states (lowercased, whole words)."""
    low = (text or '').lower()
    return [term for term in CLAIM_TERMS if re.search(r'(?<![\w-])' + re.escape(term) + r'(?![\w-])', low)]


def reject_invented_facts(text, corpus, name, *, allowed_numbers=()):
    """Numbers / prices, measurements and claims in `text` must be in `corpus` (the page evidence)."""
    if not text:
        return
    stripped = number_grounding.VERIFY.sub(' ', text)
    number_grounding.require_numbers_grounded(stripped, corpus, name, allowed_numbers)
    evidence = (corpus or '').lower()
    squashed = re.sub(r'\s+', '', evidence)
    specs = [m.group(0) for m in SPEC_MEASUREMENT.finditer(stripped) if re.sub(r'\s+', '', m.group(0).lower()) not in squashed]
    if specs:
        raise ValueError(f'{name} states specs not in the page facts: {specs[:4]}. Use only measurements from the facts '
                         'or write [VERIFY: ...] (no invented facts).')
    claims = [term for term in claims_in(stripped) if term not in claims_in(evidence)]
    if claims:
        raise ValueError(f'{name} makes claims the page facts do not support: {claims[:4]}. Remove them or write '
                         '[VERIFY: ...] (no invented facts).')


def validate_intent_content(units, corpus, queries, *, protected=(), allowed_numbers=()):
    """(label, text, short) units -> raises on the first stuffed or invented one."""
    for label, text, short in units:
        if not text:
            continue
        reject_invented_facts(text, corpus, label, allowed_numbers=() if short else allowed_numbers)
        reject_keyword_stuffing(text, queries, label, short=short, protected=protected)
