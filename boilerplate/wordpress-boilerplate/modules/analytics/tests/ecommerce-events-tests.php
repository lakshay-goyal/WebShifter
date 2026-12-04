<?php

declare(strict_types=1);
// GA4 ecommerce payload builders. Plain PHP, no WordPress.
// Run: php modules/analytics/tests/ecommerce-events-tests.php

$GLOBALS['terms'] = [];
function wp_strip_all_tags($text) { return trim(strip_tags((string) $text)); }
function wp_json_encode($data, $flags = 0) { return json_encode($data, $flags); }
function esc_attr($text) { return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8'); }
function get_the_terms($id, $taxonomy) { return $GLOBALS['terms'][$id] ?? false; }
function wc_get_price_to_display($product) { return $product->get_price(); }
function wc_get_formatted_variation($product, $flat, $names, $links) { return implode(', ', $product->get_variation_attributes()); }

final class FakeProduct
{
    /** @param array<string, string> $attributes */
    public function __construct(
        private int $id,
        private string $sku,
        private string $name,
        private string $price,
        private int $parent = 0,
        private array $attributes = []
    ) {
    }
    public function get_id() { return $this->id; }
    public function get_parent_id() { return $this->parent; }
    public function get_sku() { return $this->sku; }
    public function get_name() { return $this->name; }
    public function get_price() { return $this->price; }
    public function get_variation_attributes() { return $this->attributes; }
}

require_once __DIR__ . '/../src/ecommerce-events.php';
use Agency\Modules\Analytics\EcommerceEvents as Events;

$count = 0;
$check = static function (bool $condition, string $label) use (&$count): void {
    if (!$condition) {
        throw new RuntimeException('FAIL: ' . $label);
    }
    $count++;
};

$GLOBALS['terms'][10] = [(object) ['name' => 'Outerwear &amp; Coats'], (object) ['name' => 'Sale']];

// productData + item: simple product with a SKU.
$jacket = Events::productData(new FakeProduct(10, 'JKT-1', '<b>Rain</b> Jacket', '89.5'));
$check($jacket['id'] === 10 && $jacket['sku'] === 'JKT-1' && $jacket['price'] === 89.5, 'Simple product fields are read');
$check($jacket['category'] === 'Outerwear &amp; Coats' && $jacket['variant'] === '', 'First category, no variant for a simple product');
$item = Events::item($jacket, 2);
$check($item['item_id'] === 'JKT-1', 'item_id uses the SKU');
$check($item['item_name'] === 'Rain Jacket', 'item_name drops markup');
$check($item['item_category'] === 'Outerwear & Coats', 'item_category decodes entities');
$check($item['price'] === 89.5 && is_float($item['price']) && $item['quantity'] === 2, 'Price is a float and quantity is kept');
$check(!array_key_exists('item_variant', $item) && !array_key_exists('index', $item), 'Empty variant and index are omitted');

// Variation without SKU: ID fallback, parent category, variant text.
$variation = Events::productData(new FakeProduct(11, '', 'Rain Jacket - Blue', '90', 10, ['attribute_pa_color' => 'Blue', 'attribute_size' => 'L']));
$variationItem = Events::item($variation, 0, 3);
$check($variationItem['item_id'] === '11', 'item_id falls back to the product ID');
$check($variationItem['item_category'] === 'Outerwear & Coats', 'Variations use the parent category');
$check($variationItem['item_variant'] === 'Blue, L', 'item_variant lists the variation attributes');
$check($variationItem['quantity'] === 1 && $variationItem['index'] === 3, 'Quantity is at least 1 and index is kept');

// Product with no category and a non-numeric price.
$bare = Events::item(Events::productData(new FakeProduct(12, ' ', 'Gift', '')));
$check($bare['item_id'] === '12' && $bare['price'] === 0.0 && !isset($bare['item_category']), 'Missing price and category are safe');

// view_item
$viewItem = Events::viewItem(Events::item($jacket), 'usd');
$check($viewItem['currency'] === 'USD' && $viewItem['value'] === 89.5 && count($viewItem['items']) === 1, 'view_item has currency, value and one item');

// view_item_list: capped, indexed, list fields on every item, no quantity.
$many = [];
for ($i = 0; $i < 25; $i++) {
    $many[] = Events::item(['id' => 100 + $i, 'sku' => '', 'name' => 'P' . $i, 'price' => 1]);
}
$list = Events::viewItemList($many, 'Category Shoes!', 'Shoes');
$check(count($list['items']) === Events::LIST_LIMIT, 'view_item_list is capped at 20 items');
$check($list['item_list_id'] === 'category_shoes' && $list['item_list_name'] === 'Shoes', 'List id is slugged and name kept');
$check($list['items'][0]['index'] === 0 && $list['items'][19]['index'] === 19, 'Items are indexed from 0');
$check($list['items'][5]['item_list_id'] === 'category_shoes' && !isset($list['items'][5]['quantity']), 'Items carry list fields, not quantity');
$check(count(Events::viewItemList($many, 'x', 'X', 3)['items']) === 3, 'Custom limit is honoured');

// cart events: value = sum(price * quantity).
$cart = Events::cartEvent([Events::item($jacket, 2), Events::item(['id' => 5, 'price' => 10.335], 1)], 'eur');
$check($cart['currency'] === 'EUR' && $cart['value'] === 189.34, 'Cart value sums price times quantity');
$check(Events::cartEvent([], 'EUR')['value'] === 0.0, 'Empty cart has value 0');

// listContext
$check(Events::listContext(['shop' => true]) === ['shop', 'Shop'], 'Shop page list');
$check(Events::listContext(['taxonomy' => 'product_cat', 'slug' => 'rain-gear', 'name' => 'Rain gear']) === ['category_rain-gear', 'Rain gear'], 'Category list');
$check(Events::listContext(['taxonomy' => 'product_tag', 'slug' => 'new', 'name' => 'New']) === ['tag_new', 'New'], 'Tag list');
$check(Events::listContext(['taxonomy' => 'pa_color', 'slug' => 'blue', 'name' => 'Blue']) === ['pa_color_blue', 'Blue'], 'Attribute archive list');
$check(Events::listContext(['search' => 'boots']) === ['search_results', 'Search results'], 'Search list');

// pagePayload + jsonScript: products map is an object and markup cannot break out.
$payload = Events::pagePayload('gbp', [['name' => 'view_item', 'params' => $viewItem]], []);
$check($payload['currency'] === 'GBP' && json_encode($payload['products']) === '{}', 'Empty product map encodes as an object');
$html = Events::jsonScript(Events::SCRIPT_ID, Events::pagePayload('USD', [], ['7' => ['item_id' => '7', 'item_name' => "</script><script>alert('x')</script>"]]));
$check(str_starts_with($html, '<script type="application/json" id="agency-ecommerce-events">'), 'JSON island has the expected id');
$check(substr_count($html, '</script>') === 1 && !str_contains($html, "'"), 'Item text cannot close the script tag or inject quotes');
$decoded = json_decode(substr($html, strpos($html, '>') + 1, -strlen('</script>')), true);
$check($decoded['products']['7']['item_name'] === "</script><script>alert('x')</script>", 'Escaped JSON decodes back to the original text');

echo "ecommerce-events-tests: {$count} checks passed\n";
