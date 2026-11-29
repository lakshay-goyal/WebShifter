"""Exploration keyword candidates never come from code that leaked into served text (WordPress PHP, inline JS/CSS)."""

import unittest

from seo_agents.codebase_exploration.source_code_analysis.page_content.keyword_extraction import (code_phrase,
                                                                                                  extract_keywords,
                                                                                                  strip_code)

# Verbatim text blocks the heeman-wordpress exploration turned into 'static function', 'var array', 'args var' ...
WORDPRESS_PHP_BLOCKS = [
    '|null */ public static function currentUser(): ?array /** * @return array',
    '|\\WP_Error */ public static function apply(string $code): array|\\WP_Error /** * @return array',
    '*/ public static function sortOptions(): array /** * Build or replace query arguments on the current archive URL.',
    '@var array $args @var array $props @var array $slots string $args',
    'var array return array args var props var slots var',
    'const total = items.map((item) => item.price); return total;',
    'font-size: 14px; background-color: #fff; display: flex;',
]
COPY_BLOCKS = [
    'Handmade caramel sauce gift boxes, delivered fresh.',
    'Our return policy for handmade caramel sauce gift boxes.',
    'Read the return policy before you order.',
]


def inventory(texts):
    blocks = [{'text': t, 'location': {'file': 'theme/page-' + str(i) + '.php', 'line_start': 1}}
              for i, t in enumerate(texts)]
    return {'metadata': {'title_tags': [], 'declared_values': [], 'meta_tags': []}, 'headings': [],
            'front_matter': [], 'text_blocks': blocks, 'data_content': [], 'media': []}


def every_keyword(result):
    return {r['keyword'] for key in ('unigrams', 'bigrams', 'trigrams') for r in result[key]} | set(
        result['primary_candidates'])


class CodeTokensAreNotKeywordCandidates(unittest.TestCase):
    def test_php_js_css_tokens_never_become_candidates(self):
        keywords = every_keyword(extract_keywords(inventory(WORDPRESS_PHP_BLOCKS * 3 + COPY_BLOCKS), []))
        for leaked in ('var array', 'return array', 'args var', 'props var', 'slots var', 'args var array',
                       'string args', 'static function', 'public static', 'public static function', 'currentuser',
                       'sortoptions', 'wp_error', 'font-size', 'display flex', 'function', 'const', 'args'):
            self.assertNotIn(leaked, keywords)
        self.assertIn('caramel sauce', keywords)
        self.assertIn('return policy', keywords)

    def test_strip_code_drops_identifiers_but_keeps_copy(self):
        self.assertEqual(strip_code('public static function sortOptions(): array;'), '')
        cleaned = strip_code('Visit the caramel shop for handmade sauce, call get_posts() or $wp->query, and see fooBar '
                             'boxes of fresh treats wrapped by hand every single morning')
        for token in ('get_posts', '$wp', 'query', 'fooBar'):
            self.assertNotIn(token, cleaned)
        self.assertIn('caramel shop', cleaned)

    def test_english_phrases_with_code_words_survive(self):
        self.assertTrue(code_phrase(['return', 'array']))
        self.assertTrue(code_phrase(['static', 'function']))
        self.assertTrue(code_phrase(['args', 'var']))
        self.assertFalse(code_phrase(['return', 'policy']))
        self.assertFalse(code_phrase(['public', 'garden']))


if __name__ == '__main__':
    unittest.main()
