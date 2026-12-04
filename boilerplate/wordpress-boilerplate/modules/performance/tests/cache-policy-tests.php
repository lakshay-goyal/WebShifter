<?php

declare(strict_types=1);
// Page cache decision: personal requests are no-store, public HTML varies on Cookie.
// Run: php modules/performance/tests/cache-policy-tests.php

require_once __DIR__ . '/../src/cache-policy.php';
use Agency\Modules\Performance\CachePolicy as Policy;

$count = 0;
$check = static function (bool $condition, string $label) use (&$count): void {
    if (!$condition) {
        fwrite(STDERR, 'FAIL: ' . $label . PHP_EOL);
        exit(1);
    }
    $count++;
};

$page = ['method' => 'GET', 'html_document' => true];

$check(Policy::decide($page) === Policy::PAGE, 'Anonymous HTML page is public');
$check(Policy::decide(['method' => 'HEAD', 'html_document' => true]) === Policy::PAGE, 'HEAD follows GET');
$check(Policy::decide(['method' => 'POST', 'html_document' => true]) === null, 'POST leaves headers alone');
$check(Policy::decide(['method' => 'GET']) === Policy::NO_STORE, 'Non-HTML responses are no-store');

foreach (['woocommerce_items_in_cart', 'woocommerce_cart_hash', 'wp_woocommerce_session_abc123', 'wordpress_logged_in_x', 'wp-postpass_x', 'comment_author_x'] as $cookie) {
    $check(Policy::decide($page + ['cookies' => [$cookie => '1']]) === Policy::NO_STORE, "Cookie {$cookie} makes the page no-store");
}
$check(Policy::decide($page + ['cookies' => ['_ga' => 'x', 'woocommerce_recently_viewed' => '1|2']]) === Policy::PAGE, 'Analytics and non-personal cookies keep the page public');
$check(Policy::decide($page + ['cookies' => ['xwoocommerce_items_in_cart' => '1']]) === Policy::PAGE, 'Cookie names match exactly, not as substrings');

foreach (['add-to-cart', 'wc-ajax', 'remove_item', 'order_again'] as $arg) {
    $check(Policy::decide($page + ['query' => [$arg => '12']]) === Policy::NO_STORE, "Query argument {$arg} makes the page no-store");
}
$check(Policy::decide($page + ['query' => ['orderby' => 'price', 'paged' => '2']]) === Policy::PAGE, 'Catalogue query arguments stay public');

$check(Policy::decide($page + ['authorization' => true]) === Policy::NO_STORE, 'Authorization header is no-store');
$check(Policy::decide($page + ['response_headers' => ['Content-Type: text/html', 'Set-Cookie: a=b; path=/']]) === Policy::NO_STORE, 'A response that sets a cookie is no-store');
$check(Policy::decide($page + ['response_headers' => ['set-cookie: a=b']]) === Policy::NO_STORE, 'Set-Cookie match is case-insensitive');
$check(Policy::decide($page + ['logged_in' => true]) === Policy::NO_STORE, 'Logged-in visitors are no-store');
$check(Policy::decide($page + ['private_page' => true]) === Policy::NO_STORE, 'Cart, checkout and account pages are no-store');
$check(Policy::decide($page + ['password_required' => true]) === Policy::NO_STORE, 'Password-protected posts are no-store');
$check(Policy::decide($page + ['uncacheable' => true]) === Policy::NO_STORE, 'Previews, 404s and feeds are no-store');

$check(Policy::decide($page + ['search' => true, 'product_search' => true]) === Policy::SHORT, 'Product search gets the short public strategy');
$check(Policy::SHORT === 'public, max-age=1, stale-while-revalidate=9', 'Short strategy matches Hydrogen Cache.short()');
$check(Policy::decide($page + ['search' => true]) === Policy::NO_STORE, 'Site-wide search stays no-store');
$check(Policy::decide($page + ['search' => true, 'product_search' => true, 'cookies' => ['woocommerce_cart_hash' => 'x']]) === Policy::NO_STORE, 'Search with a cart cookie is no-store');

$check(Policy::isPublic(Policy::PAGE) && Policy::isPublic(Policy::SHORT) && !Policy::isPublic(Policy::NO_STORE) && !Policy::isPublic(null), 'isPublic reads the directive');

$check(Policy::varyHeader([]) === 'Cookie', 'Vary: Cookie is added');
$check(Policy::varyHeader(['Vary: Accept-Encoding']) === 'Accept-Encoding, Cookie', 'Existing Vary values are kept');
$check(Policy::varyHeader(['vary: Accept-Encoding, cookie']) === null, 'Vary already covering Cookie is left alone');
$check(Policy::varyHeader(['Vary: *']) === null, 'Vary: * already covers Cookie');

echo "cache-policy: {$count} checks passed" . PHP_EOL;
