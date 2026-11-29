"""Check 9 (deterministic): one audit of the <head>: the CURRENT <title>/<meta description> and head hygiene (page_plan
only validates new values), and the Open Graph / X card tags with a correctly sized share image (social_meta_findings).

Pixel widths use CHARACTER_WIDTH_RULES_IN_PRIORITY_ORDER (narrow table, wide table, upper case, digit: the first rule
that matches a character gives its Arial width; any other character gets the average lowercase width).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from functools import lru_cache
import re
from urllib.parse import urljoin, urlsplit

from seo_agents.seo_optimization.change_proposals import change_operations
from seo_agents.seo_optimization.change_proposals import expected_page_preview_renderer
from seo_agents.seo_optimization.content_validation import text_tokenization
from seo_agents.seo_optimization.content_validation.content_policy import PAGE_CONTENT_LIMITS
from seo_agents.seo_optimization.seo_check_framework.base_seo_check import BaseSeoCheck, check_result
from seo_agents.seo_optimization.seo_check_framework.page_context import PageContext
from seo_agents.shared.exploration_contract.client_facts import template_placeholders
from seo_agents.shared.exploration_contract.page_field_record import field_value
from seo_agents.shared.workflow_support.ordered_rule_chain import first_matching_rule

# ====================================================================== 12. head hygiene (deterministic)
TITLE_MAX_PX = 580        # Google desktop SERP title, Arial 20px
DESCRIPTION_MAX_PX = 920  # Google desktop SERP snippet, Arial 14px
NEAR_DUPLICATE = 0.8
PRIMARY_MAX_POSITION = 30
PLACEHOLDER_TITLES = {'react app', 'vite + react', 'vite + react + ts', 'vite app', 'vite + vue', 'vite + svelte', 'home', 'untitled',
                      'document', 'next.js', 'create next app', 'nuxt', 'gatsby', 'astro', 'my app', 'app', 'index', 'new page',
                      'welcome', 'title', 'page title', 'website', 'my website', 'angular', 'sveltekit', 'remix'}
# Arial advance widths in 1/1000 em (approximate; unknown characters use the average lowercase width).
NARROW = {**dict.fromkeys("ijl|!.,:;'", 222), **dict.fromkeys('ftrI()[]/-', 300), ' ': 278}
WIDE = {**dict.fromkeys('mwMW', 860), **dict.fromkeys('@%', 900)}


AVERAGE_LOWERCASE_WIDTH = 540


@dataclass(frozen=True)
class CharacterWidthRule:
    """One character class and its Arial advance width in 1/1000 em.

    matches(ch) -> truthy when the character is in the class; result(ch) -> its width."""

    name: str
    matches: Callable[[str], object]
    result: Callable[[str], int]


CHARACTER_WIDTH_RULES_IN_PRIORITY_ORDER = (
    CharacterWidthRule('narrow table', matches=lambda ch: ch in NARROW, result=lambda ch: NARROW[ch]),
    CharacterWidthRule('wide table', matches=lambda ch: ch in WIDE, result=lambda ch: WIDE[ch]),
    CharacterWidthRule('other upper case', matches=lambda ch: ch.isupper(), result=lambda ch: 690),
    CharacterWidthRule('digit', matches=lambda ch: ch.isdigit(), result=lambda ch: 556),
)


def px_width(text, size):
    total = 0
    for ch in text or '':
        rule = first_matching_rule(CHARACTER_WIDTH_RULES_IN_PRIORITY_ORDER, ch)
        total += rule.result(ch) if rule else AVERAGE_LOWERCASE_WIDTH
    return round(total * size / 1000)


def whitespace_collapsed_text_or_empty(text):
    """Whitespace collapsed and trimmed; non-strings -> ''."""
    return re.sub(r'\s+', ' ', text).strip() if isinstance(text, str) else ''


@lru_cache(maxsize=8192)
def words_without_stopwords(text):
    """The text's lowercase words minus CONTENT_CHECK_STOPWORDS (computed once per text: every page compares its
    title with every other page's title)."""
    return frozenset(w for w in text_tokenization.lowercase_words_without_markup(text) if w not in text_tokenization.CONTENT_CHECK_STOPWORDS)


def content_word_set(text, drop=()):
    """Set of text_tokenization.lowercase_words_without_markup words that are not stopwords and not in drop."""
    words = words_without_stopwords(text) if isinstance(text, str) else text_tokenization.lowercase_words_without_markup(text)
    return {w for w in words if w not in text_tokenization.CONTENT_CHECK_STOPWORDS and w not in drop}


def content_word_jaccard(a, b, drop=()):
    """Jaccard similarity of the content-word sets of two texts (stopwords and `drop` removed)."""
    left, right = content_word_set(a, drop), content_word_set(b, drop)
    if not left or not right:
        return 0.0
    return len(left & right) / len(left | right)


def exact_and_near_duplicates(text, others, drop=()):
    """(exact, near) matches of `text` among the other pages' values."""
    exact, near = [], []
    if not text:
        return exact, near
    key = whitespace_collapsed_text_or_empty(text).lower()
    for other in others or []:
        if not isinstance(other, str) or not other.strip():
            continue
        if whitespace_collapsed_text_or_empty(other).lower() == key:
            exact.append(other)
        elif content_word_jaccard(text, other, drop) >= NEAR_DUPLICATE:
            near.append(other)
    return exact, near


def meta_attr(tag, name):
    for key, item in (tag or {}).items():
        if isinstance(key, str) and key.lower() == name:
            return item
    return None


def has_charset(ctx, meta_tags):
    content_type = ((ctx.get('http') or {}).get('headers') or {}).get('content-type') or ''
    if 'charset=' in str(content_type).lower():
        return True
    for tag in meta_tags:
        if not isinstance(tag, dict):
            continue
        if meta_attr(tag, 'charset'):
            return True
        if str(meta_attr(tag, 'http-equiv') or '').lower() == 'content-type' and 'charset=' in str(tag.get('content') or '').lower():
            return True
    return False


def title_findings(ctx, note, title, description, name, *, brand_words, title_px, owner, report_title, shell_report,
                   shell_suffix):
    """Current <title>: missing, length/pixel width, placeholder, brand-only/brand suffix, equals description, duplicates,
    primary keyword position."""
    t_low, t_high = PAGE_CONTENT_LIMITS['TITLE_CHARS']
    if not title and report_title:
        note('head.title_missing', 'The page has no <title>; every route needs its own descriptive title.', 'high')
    elif title:
        if len(title) < t_low and report_title:
            note('head.title_length', f'Title is {len(title)} characters (aim for {t_low}-{t_high}); it under-describes the page.',
                 'medium', {'title': title, 'chars': len(title)})
        elif (len(title) > t_high or title_px > TITLE_MAX_PX) and report_title:
            note('head.title_length', f'Title is {len(title)} characters / ~{title_px}px; Google truncates beyond ~{TITLE_MAX_PX}px '
                 f'({t_high} chars). Put the distinguishing words first.', 'medium', {'title': title, 'chars': len(title), 'px': title_px})
        if text_tokenization.lowercase_ascii_words_without_markup(title) in PLACEHOLDER_TITLES:
            if shell_report:
                note('head.title_placeholder', f'Title "{title}" is a framework/boilerplate placeholder, not a description of this '
                     'page.' + shell_suffix, 'high', {'title': title})
        elif name and text_tokenization.lowercase_ascii_words_without_markup(title) == text_tokenization.lowercase_ascii_words_without_markup(name):
            note('head.title_brand_only', f'Title is only the brand name "{name}"; add what the page is about before the brand.',
                 'high', {'title': title})
        if name and text_tokenization.lowercase_ascii_words_without_markup(title) != text_tokenization.lowercase_ascii_words_without_markup(name):
            count = title.lower().count(name.lower())
            if count >= 2:
                note('head.title_brand', f'Brand "{name}" appears {count} times in the title; keep it once (as a suffix).', 'low',
                     {'title': title})
            elif count == 0 and owner:  # a site-wide convention: reported once, on the home page
                note('head.title_brand', f'Title has no brand suffix ("... | {name}"); a consistent suffix across the site helps '
                     'recognition in results.', 'low', {'title': title})
        if description and whitespace_collapsed_text_or_empty(description).lower() == title.lower():
            note('head.title_equals_description', 'The meta description repeats the title word for word; write a one-line answer '
                 'with a reason to click instead.', 'medium', {'title': title})
        exact, near = exact_and_near_duplicates(title, ctx.get('other_titles'), brand_words)
        if (exact or near) and shell_report:
            note('head.title_duplicate', f'Title is {"identical" if exact else "nearly identical"} to {len(exact) + len(near)} other '
                 'page(s); each URL needs a unique title or search engines rewrite/fold them.' + shell_suffix,
                 'high' if exact else 'medium',
                 {'title': title, 'exact': exact[:5], 'near': near[:5]})
        primary = ctx.primary_keyword_intent_first()
        if isinstance(primary, str) and primary.strip():
            position = title.lower().find(primary.strip().lower())
            if position > PRIMARY_MAX_POSITION:
                note('head.title_keyword_position', f'Primary keyword "{primary}" starts at character {position}; front-load it '
                     f'(within the first {PRIMARY_MAX_POSITION}) so it survives truncation.', 'low',
                     {'title': title, 'primary': primary, 'position': position})


def template_placeholder_findings(note, title, description):
    """A title / description that still holds a template placeholder ({shop.name}, ${site.name}, {{ shop.name }}) after
    exploration and the reader filled the brand from the client facts: the page renders (or is read as) the literal."""
    for field, value in (('title', title), ('description', description)):
        names = template_placeholders(value)
        if names:
            label = 'Title' if field == 'title' else 'Meta description'
            note(f'head.{field}_template_placeholder',
                 f'{label} renders a literal placeholder ("{value}"): {", ".join("{" + n + "}" for n in names)} was not filled '
                 'with a real value. Make sure the template variable resolves (or write the text out) so search results '
                 f'never show the braces.', 'high', {field: value, 'placeholders': names})


def description_findings(ctx, note, description, *, brand_words, description_px, report_description, shell_report,
                         shell_suffix):
    """Current meta description: missing, length/pixel width, duplicates."""
    d_low, d_high = PAGE_CONTENT_LIMITS['DESCRIPTION_CHARS']
    if not description and report_description:
        note('head.description_missing', 'No meta description; search engines will pick arbitrary page text for the snippet.', 'high')
    elif description:
        if len(description) < d_low and report_description:
            note('head.description_length', f'Meta description is {len(description)} characters (aim for {d_low}-{d_high}).', 'low',
                 {'description': description, 'chars': len(description)})
        elif (len(description) > d_high or description_px > DESCRIPTION_MAX_PX) and report_description:
            note('head.description_length', f'Meta description is {len(description)} characters / ~{description_px}px; it will be '
                 f'truncated beyond ~{DESCRIPTION_MAX_PX}px.', 'low',
                 {'description': description, 'chars': len(description), 'px': description_px})
        exact, near = exact_and_near_duplicates(description, ctx.get('other_descriptions'), brand_words)
        if (exact or near) and shell_report:
            note('head.description_duplicate', f'Meta description is {"identical" if exact else "nearly identical"} to '
                 f'{len(exact) + len(near)} other page(s); write one per URL.' + shell_suffix,
                 'medium' if exact else 'low',
                 {'description': description, 'exact': exact[:5], 'near': near[:5]})


def meta_tag_findings(ctx, note, changes):
    """Meta keywords (a remove change), meta refresh and charset. Returns (keywords, refresh) for the result data."""
    # ---- meta keywords (ignored by Google, leaks targeting to competitors)
    keywords = ctx.head_field_value('keywords')
    if isinstance(keywords, str) and keywords.strip():
        changes.append(change_operations.make_change(ctx, 'head_hygiene', 'head.meta_keywords', keywords, None,
                                       target=ctx.head_field_change_target('keywords'), op='remove', confidence=0.8, impact='low',
                                       rationale='<meta name="keywords"> is ignored by Google and publishes your keyword targeting'))

    # ---- raw meta tags (only when exploration persisted them)
    meta_tags = [t for t in (ctx.get('meta_tags') or []) if isinstance(t, dict)]
    refresh = [t for t in meta_tags if str(meta_attr(t, 'http-equiv') or '').lower() == 'refresh']
    if refresh:
        note('head.meta_refresh', 'A <meta http-equiv="refresh"> redirect/reload is present; use a server-side 301/308 instead '
             '(meta refresh is a weak, slow redirect signal and hurts accessibility).', 'high',
             {'content': [t.get('content') for t in refresh][:3]})
    if meta_tags and not has_charset(ctx, meta_tags):
        note('head.charset', 'No character encoding declared (no <meta charset> and no charset in Content-Type); add '
             '<meta charset="utf-8"> as the first element in <head>.', 'low')
    return keywords, refresh


# ====================================================================== Open Graph / X card (was social_meta)
def absolute_share_image_url(ctx, src):
    """Absolute URL for a share image (social crawlers do not resolve relative og:image paths)."""
    src = whitespace_collapsed_text_or_unchanged(src)
    if not src or re.match(r'(?i)^(?:https?:|data:)', src):
        return src
    origin = ctx.get('origin') if isinstance(ctx.get('origin'), str) else ''
    if src.startswith('//'):
        return (urlsplit(origin).scheme or 'https') + ':' + src
    if not origin:
        return src
    base = (ctx.get('absolute_url') or origin + '/') if not src.startswith('/') else origin + '/'
    return urljoin(base, src)


def whitespace_collapsed_text_or_unchanged(text):
    """Whitespace collapsed and trimmed; non-strings are returned unchanged."""
    return re.sub(r'\s+', ' ', text).strip() if isinstance(text, str) else text


def og_locale(lang):
    """'en-US' -> 'en_US'; a bare language ('en') has no known region, so no og:locale is proposed."""
    match = re.match(r'^([a-z]{2,3})[-_]([a-z]{2})$', str(lang or '').strip(), re.I)
    return f'{match.group(1).lower()}_{match.group(2).upper()}' if match else None


def share_image(ctx):
    """og:image must be absolute and ~1200x630 (1.91:1); otherwise it is a client input, not a guess."""
    current = field_value(ctx.social_tag_fields('og').get('image'))
    if current:
        return absolute_share_image_url(ctx, current), None
    for image in ctx['images']:
        natural = image.get('natural') or []
        if image.get('src') and len(natural) == 2 and all(isinstance(n, (int, float)) and n > 0 for n in natural) \
                and natural[0] >= 1200 and 1.85 <= natural[0] / natural[1] <= 1.97:
            return absolute_share_image_url(ctx, image['src']), None
    return '[VERIFY: 1200x630 share image]', '1200x630 share image (og:image); page screenshots are the wrong size/aspect'


def social_meta_findings(ctx):
    """Open Graph and X card tags from the planned (else current) title/description and a sized share image:
    (expected {tag: value}, changes, client inputs)."""
    plan = ctx.page_plan()
    title = plan.get('title') or ctx['title']
    description = plan.get('description') or ctx['description']
    name = ctx.brand_name()
    og = ctx.social_tag_fields('og')
    tw = ctx.social_tag_fields('twitter')
    og_title = title
    if name and title:
        stripped = re.split(r'\s+[|—–-]\s+' + re.escape(name) + r'\s*$', title)[0]
        og_title = stripped if len(stripped) >= 10 else title
    image, needed = share_image(ctx)
    expected = [('og:title', og_title), ('og:description', description), ('og:type', 'article' if ctx.page_type() == 'article' else 'website'),
                ('og:url', ctx['absolute_url'] or ctx['url']), ('og:image', image), ('og:site_name', name),
                ('og:locale', og_locale(ctx.get('lang'))), ('twitter:card', 'summary_large_image')]
    expected = [(k, e) for k, e in expected if e]
    inputs = []
    changes = []
    # Without a usable share image the share-image changes wait for the owner (needs_input).
    image_status = 'needs_input' if needed else 'proposed'
    if not og and not tw:
        # nothing exists yet: one atomic insert (no per-tag + composite duplicates)
        change = change_operations.make_change(ctx, 'head_hygiene', 'head.social', None, dict(expected), target=ctx.head_insertion_target('head.social'),
                                 op='insert_node', confidence=0.85, html=expected_page_preview_renderer.head_tags(expected),
                                 rationale='Share preview (Open Graph / X card); social crawlers do not run JavaScript',
                                 status=image_status)
        changes.append(change)
    else:
        for key, exp in expected:
            group, prop = key.split(':', 1)
            cur_field = (og if group == 'og' else tw).get(prop)
            cur = field_value(cur_field)
            if whitespace_collapsed_text_or_unchanged(cur) == whitespace_collapsed_text_or_unchanged(exp):
                continue
            field = 'head.' + key.replace(':', '.')
            changes.append(change_operations.make_change(ctx, 'head_hygiene', field, cur, exp,
                                           target=change_operations.target_of(cur_field, attr='content') or ctx.head_insertion_target('head.' + key),
                                           op='set_attr' if cur else 'insert_node', confidence=0.8, html=expected_page_preview_renderer.head_tags([(key, exp)]),
                                           rationale='Share preview (Open Graph / X card)',
                                           status=image_status if field == 'head.og.image' else 'proposed'))
    if needed and changes:
        inputs.append(change_operations.client_input(ctx, needed, change=changes[0]['id'], field='head.og.image'))
    return dict(expected), changes, inputs



def check_head_hygiene(ctx, prior=None, writer=None):
    ctx = PageContext.of(ctx, prior or {})
    changes, advice = [], []
    title = whitespace_collapsed_text_or_empty(ctx.get('title') or ctx.head_field_value('title'))
    description = whitespace_collapsed_text_or_empty(ctx.get('description') or ctx.head_field_value('description'))
    name = whitespace_collapsed_text_or_empty(ctx.brand_name() or '')
    brand_words = set(text_tokenization.lowercase_words_without_markup(name))
    title_px = px_width(title, 20)
    description_px = px_width(description, 14)
    note = lambda topic, text, impact='medium', evidence=None: advice.append(  # noqa: E731
        change_operations.advice(ctx, 'head_hygiene', topic, text, impact=impact, evidence=evidence))
    # A shared shell serves one <head> to every route: duplicate/placeholder titles are a symptom of the missing prerender
    # (technical check owns that change), so report them once on the home page instead of on every route.
    shell = ctx.get('head_scope') == 'shared-shell'
    owner = ctx.reports_site_wide_items()
    shell_report = not shell or bool(owner)
    # page_plan already proposes a new title/description when the current one is missing or out of range: no second report
    planned = ctx.fields_changed_by('page_plan')
    report_title = shell_report and 'head.title' not in planned
    report_description = shell_report and 'head.description' not in planned
    shell_note = ' (Shared shell: every route serves this same <head>; the root fix is prerendering / per-route heads.)'
    shell_suffix = shell_note if shell else ''

    title_findings(ctx, note, title, description, name, brand_words=brand_words, title_px=title_px, owner=owner,
                   report_title=report_title, shell_report=shell_report, shell_suffix=shell_suffix)
    description_findings(ctx, note, description, brand_words=brand_words, description_px=description_px,
                         report_description=report_description, shell_report=shell_report, shell_suffix=shell_suffix)
    if shell_report:
        template_placeholder_findings(note, title, description)
    keywords, refresh = meta_tag_findings(ctx, note, changes)

    data = {'title': title or None, 'title_chars': len(title), 'title_px': title_px, 'description_chars': len(description),
            'description_px': description_px, 'meta_keywords': bool(isinstance(keywords, str) and keywords.strip()),
            'meta_refresh': bool(refresh)}
    social_expected, social_changes, inputs = social_meta_findings(ctx)
    data['social'] = {'expected': social_expected}
    return check_result(data=data, changes=changes + social_changes, advice=advice, client_inputs=inputs)


class HeadHygieneCheck(BaseSeoCheck):
    """Check: Current title/description length, pixel width, placeholders, duplicates, brand, meta keywords/refresh/charset,
    Open Graph / X card tags (deterministic)."""

    name = 'head_hygiene'
    skill = 'head-hygiene'
    seo_category = 'on_page'
    uses_model = False
    depends_on = ()

    def run(self, ctx, prior, writer):
        return check_head_hygiene(ctx, prior or {}, writer)
