"""The page plan's `intent` block (C6 owner extension): what a searcher wants from this page and how the plan answers it.

    classify_intent(page_type, queries, *, brand=None, site_type=None)
        deterministic first: a page-type prior (PAGE_TYPE_PRIOR, weight PRIOR_WEIGHT) plus one point per query term
        signal (INTENT_TERMS; the primary query counts twice, a short query naming the brand counts twice as navigational) ->
        {primary_intent, margin, evidence: {page_type, page_type_prior, signals, scores}}
    refined_intent(classified, model_intent, source)
        the search-intent check (a model, or the researched plan) may refine the classifier's answer when the classifier
        is unsure (margin no larger than the page-type prior alone) or the queries carry signals for the model's intent
    intent_block(ctx, answer)
        {primary_intent, evidence, target_queries, query_source, degraded, questions, content_gaps, content_outline}
        for one indexable page, from the page context (PageContext) and the validated page-plan answer.

Without researched keywords (no DataForSEO / GSC credentials) the target queries are the intent check's model
hypotheses: `query_source: 'model'` and `degraded: true`.
"""

from __future__ import annotations

import re

from seo_agents.seo_optimization.content_validation import keyword_coverage_checks
from seo_agents.seo_optimization.content_validation.content_policy import PRIMARY_INTENTS

RESEARCHED = 'keyword-research'
INTENT_TERMS = (
    ('transactional', ('buy', 'price', 'prices', 'cheap', 'deal', 'deals', 'discount', 'order', 'shop', 'sale', 'for sale',
                       'coupon', 'near me', 'delivery', 'cost', 'in stock')),
    ('commercial', ('best', 'top', 'vs', 'versus', 'review', 'reviews', 'compare', 'comparison', 'alternative',
                    'alternatives', 'ideas', 'types of', 'collection', 'range')),
    ('informational', ('how', 'what', 'why', 'when', 'where', 'who', 'guide', 'tutorial', 'tips', 'meaning', 'learn',
                       'examples')),
    ('navigational', ('login', 'sign in', 'contact', 'about', 'official', 'website', 'portfolio')),
)
PAGE_TYPE_PRIOR = {'product': 'transactional', 'collection': 'commercial', 'article': 'informational',
                   'docs': 'informational', 'home': 'navigational', 'about': 'navigational', 'contact': 'navigational',
                   'profile': 'navigational', 'other': 'informational'}
PRIOR_WEIGHT = 2
MODEL_INTENT_ALIASES = {'local': 'transactional'}
PAGE_TYPE_NEEDS = {
    'product': (('materials', r'\b(?:material|made (?:of|from)|wood|steel|cotton|leather|oak|teak|fabric)\b'),
                ('dimensions', r'\b(?:dimensions?|size|width|height|depth|\d+\s?(?:cm|mm|in|inch))\b'),
                ('use cases', r'\b(?:use|ideal for|perfect for|designed for)\b'),
                ('care', r'\b(?:care|clean|maintain|wash)\b')),
    'collection': (('intro copy', None), ('links to child collections', None)),
}
COLLECTION_INTRO_WORDS = 120


def term_hits(query, terms):
    low = ' ' + ' '.join(re.findall(r"[a-z0-9']+", (query or '').lower())) + ' '
    return [t for t in terms if f' {t} ' in low]


def classify_intent(page_type, queries, *, brand=None, site_type=None):
    """The deterministic intent: page-type prior + query term signals (see the module docstring)."""
    prior = PAGE_TYPE_PRIOR.get(page_type or 'other', 'informational')
    if page_type == 'collection' and site_type not in (None, 'ecommerce', 'business', 'other'):
        prior = 'informational'  # a blog / projects list on a personal or publisher site
    scores = {intent: 0 for intent in PRIMARY_INTENTS}
    scores[prior] += PRIOR_WEIGHT
    signals = []
    for index, query in enumerate(q for q in queries if q):
        weight = 2 if index == 0 else 1
        for intent, terms in INTENT_TERMS:
            for term in term_hits(query, terms):
                scores[intent] += weight
                signals.append({'query': query, 'term': term, 'intent': intent})
        if brand and keyword_coverage_checks.contains_query(query, brand) and len(query.split()) <= len(brand.split()) + 1:
            scores['navigational'] += 2 * weight
            signals.append({'query': query, 'term': brand, 'intent': 'navigational'})
    ranked = sorted(PRIMARY_INTENTS, key=lambda i: (-scores[i], i != prior))
    return {'primary_intent': ranked[0], 'margin': scores[ranked[0]] - scores[ranked[1]],
            'evidence': {'page_type': page_type or 'other', 'page_type_prior': prior, 'signals': signals[:12],
                         'scores': scores}}


def refined_intent(classified, model_intent, source):
    """(primary_intent, refined_by) where refined_by is None, 'model' or 'keyword-research'."""
    model_intent = MODEL_INTENT_ALIASES.get(model_intent, model_intent)
    own = classified['primary_intent']
    if model_intent not in PRIMARY_INTENTS or model_intent == own:
        return own, None
    supported = any(s['intent'] == model_intent for s in classified['evidence']['signals'])
    if classified['margin'] <= PRIOR_WEIGHT or supported or source == RESEARCHED:
        return model_intent, RESEARCHED if source == RESEARCHED else 'model'
    return own, None


def target_queries(keywords):
    """[{query, role}] in priority order: primary, secondary, short-tail, conversational."""
    rows = [{'query': keywords.get('primary'), 'role': 'primary'}]
    rows += [{'query': q, 'role': role} for role, key in (('secondary', 'secondary'), ('short_tail', 'short_tail'),
                                                          ('conversational', 'conversational')) for q in keywords.get(key) or []]
    seen, out = set(), []
    for row in rows:
        if row['query'] and row['query'].lower() not in seen:
            seen.add(row['query'].lower())
            out.append(row)
    return out


def answered_by(question, answer, ignore=()):
    """The plan slot answering `question`: 'faq[i]', 'sections[i]', 'outline[i]', 'direct_answer' or None."""
    for i, item in enumerate(answer.get('faq') or []):
        if keyword_coverage_checks.covers_question(question, item.get('question') or '', ignore=ignore):
            return f'faq[{i}]'
    for i, section in enumerate(answer.get('sections') or []):
        if keyword_coverage_checks.covers_question(question, section.get('heading') or '', ignore=ignore):
            return f'sections[{i}]'
    for i, item in enumerate(answer.get('outline') or []):
        if keyword_coverage_checks.covers_question(question, item.get('text') or '', ignore=ignore):
            return f'outline[{i}]'
    if (answer.get('questions_covered') or {}).get(question):
        return answer['questions_covered'][question]
    return None


def page_type_gaps(page_type, corpus, main_words, child_links):
    """What a page of this type is expected to say but the page evidence does not (rule gaps)."""
    gaps = []
    for need, pattern in PAGE_TYPE_NEEDS.get(page_type, ()):
        if page_type == 'collection':
            missing = (main_words or 0) < COLLECTION_INTRO_WORDS if need == 'intro copy' else not child_links
        else:
            missing = not re.search(pattern, corpus or '', re.I)
        if missing:
            gaps.append({'gap': need, 'source': 'rule'})
    return gaps


def content_gaps(ctx, answer, questions, intent):
    keywords = ctx.target_keywords()
    source = RESEARCHED if keywords.get('source') == RESEARCHED else 'model'
    gaps = [{'gap': g, 'source': source} for g in keywords.get('content_gaps') or [] if isinstance(g, str)]
    if isinstance(ctx.intent().get('answer_gap'), str) and ctx.intent()['answer_gap'].strip():
        gaps.append({'gap': ctx.intent()['answer_gap'].strip(), 'source': 'model'})
    gaps += [{'gap': g.strip(), 'source': 'model'} for g in answer.get('content_gaps') or [] if isinstance(g, str) and g.strip()]
    child_links = [l for l in ctx.get('links') or [] if isinstance(l, dict) and re.search(r'/collections/[^/?#]+', str(l.get('href') or ''))]
    gaps += page_type_gaps(ctx.page_type(), ctx.get('corpus'), ctx.get('main_words'), child_links)
    gaps += [{'gap': f'answer "{q["question"]}"', 'source': 'rule'} for q in questions if not q['answered_by']]
    if intent == 'transactional' and not answer.get('cta'):
        gaps.append({'gap': 'a clear next step (buy / enquire) for a transactional searcher', 'source': 'rule'})
    seen, out = set(), []
    for gap in gaps:
        if gap['gap'].lower() not in seen:
            seen.add(gap['gap'].lower())
            out.append(gap)
    return out


def content_outline(answer, questions, intent, max_faq):
    """The answer-first outline: the summary paragraph, the sections (and the question each answers) and the FAQ only
    when justified (the page may carry one, the intent is not navigational, and the questions are not headings)."""
    by_slot = {q['answered_by']: q['question'] for q in questions if q['answered_by']}
    sections = [{'level': o.get('level', 2), 'heading': o.get('text'), 'answers': by_slot.get(f'outline[{i}]')}
                for i, o in enumerate(answer.get('outline') or [])]
    sections += [{'level': s.get('level', 2), 'heading': s.get('heading'), 'answers': by_slot.get(f'sections[{i}]')}
                 for i, s in enumerate(answer.get('sections') or [])]
    faq = list(answer.get('faq') or [])
    justified = bool(faq) and max_faq > 0 and intent != 'navigational'
    reason = ('follow-up questions searchers ask that no heading covers' if justified else
              'no FAQ: ' + ('navigational intent' if intent == 'navigational' and faq else 'nothing qualifies'))
    return {'summary': answer.get('direct_answer'), 'sections': sections,
            'faq': [{'question': q['question'], 'answer': q['answer']} for q in faq] if justified else [],
            'faq_reason': reason}


def intent_block(ctx, answer, *, max_faq):
    """The `intent` block of one page plan (see the module docstring)."""
    keywords = ctx.target_keywords()
    researched = keywords.get('source') == RESEARCHED
    queries = target_queries(keywords)
    classified = classify_intent(ctx.page_type(), [q['query'] for q in queries], brand=ctx.brand_name(),
                                 site_type=ctx.site_type())
    model_intent = answer.get('primary_intent') or ctx.intent().get('intent')
    primary, refined_by = refined_intent(classified, model_intent, RESEARCHED if researched else 'model')
    names = [ctx.brand_name()] + list(ctx.intent().get('entities') or [])
    questions = [{'question': q, 'answered_by': answered_by(q, answer, names)}
                 for q in dict.fromkeys(keywords.get('questions') or []) if q]
    return {
        'primary_intent': primary,
        'evidence': {**classified['evidence'], 'classifier_intent': classified['primary_intent'],
                     'model_intent': model_intent, 'refined_by': refined_by},
        'target_queries': queries,
        'query_source': RESEARCHED if researched else 'model',
        'degraded': not researched,
        'questions': questions,
        'content_gaps': content_gaps(ctx, answer, questions, primary),
        'content_outline': content_outline(answer, questions, primary, max_faq),
    }
