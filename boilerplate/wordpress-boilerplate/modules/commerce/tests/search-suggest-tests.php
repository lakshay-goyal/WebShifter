<?php

declare(strict_types=1);
// Search-as-you-type: term caps, public product fields and category links.
// Run: php modules/commerce/tests/search-suggest-tests.php

namespace {
    define('ABSPATH', '/fixture/');
    $GLOBALS['transients'] = [];
    $GLOBALS['queries'] = 0;
    function wp_strip_all_tags($text) { return strip_tags((string) $text); }
    function sanitize_text_field($text) { return trim(strip_tags((string) $text)); }
    function get_term_link($term) { return $term->slug === 'broken' ? new stdClass() : 'https://shop.test/category/' . $term->slug . '/'; }
    function home_url($path = '') { return 'https://shop.test' . $path; }
    function add_query_arg(array $args, string $url) { return $url . '?' . http_build_query($args); }
    function get_transient($key) { return $GLOBALS['transients'][$key] ?? false; }
    function set_transient($key, $value, $ttl) { $GLOBALS['transients'][$key] = $value; return true; }
    function taxonomy_exists($taxonomy) { return true; }
    function get_terms(array $args) {
        return [(object) ['term_id' => 4, 'name' => 'Linen', 'slug' => 'linen', 'count' => 3]];
    }
}

namespace Agency\Modules\Commerce {
    final class Settings { public static function currency(): string { return 'USD'; } }
    final class Pagination { public static function size($size, int $default): int { return (int) ($size ?? $default); } }
    final class ProductRepository
    {
        public static function query(array $args): array
        {
            $GLOBALS['queries']++;
            $items = [];
            for ($i = 1; $i <= 9; $i++) {
                $items[] = ['id' => $i, 'name' => "Linen shirt {$i}", 'url' => "https://shop.test/p/{$i}/", 'price_formatted' => '$40.00',
                    'regular_formatted' => '$50.00', 'on_sale' => $i === 1, 'in_stock' => $i !== 2, 'description' => 'secret long text',
                    'image' => $i === 3 ? null : ['id' => 10, 'src' => "https://shop.test/{$i}.jpg", 'alt' => 'Shirt']];
            }
            return ['items' => array_slice($items, 0, (int) $args['per_page'])];
        }
    }
}

namespace {
    require_once __DIR__ . '/../lib/Search.php';
    use Agency\Modules\Commerce\Search;

    $count = 0;
    $check = static function (bool $condition, string $label) use (&$count): void {
        if (!$condition) {
            fwrite(STDERR, 'FAIL: ' . $label . PHP_EOL);
            exit(1);
        }
        $count++;
    };

    $check(Search::suggestTerm('  a ') === '', 'One character is too short to suggest');
    $check(Search::suggestTerm("  linen \n  shirt ") === 'linen shirt', 'Whitespace collapses');
    $check(Search::suggestTerm('<b>linen</b>') === 'linen', 'Tags are stripped');
    $check(mb_strlen(Search::suggestTerm(str_repeat('é', 400))) === Search::SUGGEST_MAX_LENGTH, 'Terms are capped at 100 characters');

    $empty = Search::suggest('x');
    $check($empty['products'] === [] && $empty['categories'] === [] && $GLOBALS['queries'] === 0, 'Short terms skip the catalogue query');

    $result = Search::suggest('linen');
    $check(count($result['products']) === Search::SUGGEST_PRODUCTS, 'Suggestions return six products');
    $check($result['url'] === 'https://shop.test/?s=linen&post_type=product', 'View-all URL is the product search page');
    $first = $result['products'][0];
    $check(array_keys($first) === ['id', 'name', 'url', 'price', 'regular_price', 'in_stock', 'image'], 'Only public card fields are returned');
    $check($first['regular_price'] === '$50.00' && $result['products'][1]['regular_price'] === '', 'Compare-at price only when on sale');
    $check($result['products'][1]['in_stock'] === false, 'Stock state is kept');
    $check($result['products'][2]['image'] === null && $first['image'] === ['src' => 'https://shop.test/1.jpg', 'alt' => 'Shirt'], 'Image is src and alt only');
    $check($result['categories'] === [['id' => 4, 'name' => 'Linen', 'url' => 'https://shop.test/category/linen/', 'count' => 3]], 'Matching categories are linked');

    Search::suggest('LINEN');
    $check($GLOBALS['queries'] === 1, 'Repeat terms are served from the transient, case-insensitively');

    $cats = Search::suggestionCategories([(object) ['term_id' => 1, 'name' => 'Broken', 'slug' => 'broken'], 'junk', (object) ['term_id' => 2, 'name' => 'Wool', 'slug' => 'wool']]);
    $check(count($cats) === 1 && $cats[0]['name'] === 'Wool', 'Terms without a link are skipped');

    echo "search-suggest: {$count} checks passed" . PHP_EOL;
}
