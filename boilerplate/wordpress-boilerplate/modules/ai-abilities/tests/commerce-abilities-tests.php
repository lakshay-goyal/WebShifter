<?php

declare(strict_types=1);
// Pure product mapping for agency/search-products and agency/get-product. No WordPress needed.
// Run: php modules/ai-abilities/tests/commerce-abilities-tests.php

require_once __DIR__ . '/../src/commerce-abilities.php';
use Agency\AiAbilities\CommerceAbilities as Commerce;

$count = 0;
$check = static function (bool $condition, string $label) use (&$count): void {
    if (!$condition) {
        throw new RuntimeException('FAIL: ' . $label);
    }
    $count++;
};

/** WC_Product-like stub. Real methods (not __call) because the mapper checks method_exists(). */
final class StubProduct
{
    /** @param array<string, mixed> $data */
    public function __construct(private array $data) {}
    private function v(string $key): mixed { return $this->data[$key] ?? null; }
    public function get_id(): int { return (int) $this->data['id']; }
    public function is_in_stock(): bool { return (bool) $this->v('in_stock'); }
    public function is_on_sale(): bool { return (bool) $this->v('on_sale'); }
    public function get_type(): mixed { return $this->v('type'); }
    public function get_status(): mixed { return $this->v('status'); }
    public function get_catalog_visibility(): mixed { return $this->v('catalog_visibility'); }
    public function get_post_password(): mixed { return $this->v('post_password'); }
    public function get_name(): mixed { return $this->v('name'); }
    public function get_slug(): mixed { return $this->v('slug'); }
    public function get_permalink(): mixed { return $this->v('permalink'); }
    public function get_price(): mixed { return $this->v('price'); }
    public function get_regular_price(): mixed { return $this->v('regular_price'); }
    public function get_sale_price(): mixed { return $this->v('sale_price'); }
    public function get_image_id(): mixed { return $this->v('image_id'); }
    public function get_sku(): mixed { return $this->v('sku'); }
    public function get_stock_status(): mixed { return $this->v('stock_status'); }
    public function get_stock_quantity(): mixed { return $this->v('stock_quantity'); }
    public function get_short_description(): mixed { return $this->v('short_description'); }
    public function get_description(): mixed { return $this->v('description'); }
    public function get_average_rating(): mixed { return $this->v('average_rating'); }
    public function get_review_count(): mixed { return $this->v('review_count'); }
    public function get_category_ids(): mixed { return $this->v('category_ids'); }
    public function get_children(): mixed { return $this->v('children'); }
    public function get_attributes(): mixed { return $this->v('attributes'); }
}

final class StubAttribute
{
    /** @param array<int, string> $options */
    public function __construct(private string $name, private array $options, private bool $visible, private bool $variation) {}
    public function get_name(): string { return $this->name; }
    public function get_options(): array { return $this->options; }
    public function get_visible(): bool { return $this->visible; }
    public function get_variation(): bool { return $this->variation; }
}

$base = [
    'id' => 42, 'type' => 'variable', 'status' => 'publish', 'catalog_visibility' => 'visible', 'post_password' => '',
    'name' => 'Linen <em>Shirt</em>', 'slug' => 'linen-shirt', 'permalink' => 'https://shop.test/product/linen-shirt/',
    'price' => '49.5', 'regular_price' => '59', 'sale_price' => '49.5', 'in_stock' => true, 'on_sale' => true,
    'image_id' => 7, 'sku' => 'LIN-1', 'stock_status' => 'instock', 'stock_quantity' => null,
    'short_description' => '<p>Soft &amp; breathable.</p>[gallery ids="1,2"]<script>alert(1)</script>',
    'description' => '<h2>Care</h2><p>Wash cold.</p>' . str_repeat('<p>Long text here. </p>', 400),
    'average_rating' => '4.666', 'review_count' => 3, 'category_ids' => [5, 0, 9], 'children' => [101, 102, 103],
    'attributes' => [
        'pa_color' => new StubAttribute('pa_color', ['Blue', 'Sand'], true, true),
        'secret' => new StubAttribute('secret', ['internal'], false, false),
        'material' => new StubAttribute('material', ['Linen', ' ', 'Linen'], true, false),
    ],
];
$context = [
    'currency' => 'EUR',
    'image' => static fn (int $id): string => "https://shop.test/img-{$id}.jpg",
    'category_names' => static fn (array $ids): array => array_map(static fn (int $id): string => "Cat {$id}", $ids),
    'attribute_label' => static fn (string $name): string => $name === 'pa_color' ? 'Colour' : '',
];

// Input normalisation.
$check(Commerce::normalizeQuery("  linen \n <b>shirt</b>  ") === 'linen shirt', 'Query is trimmed, collapsed and tag-free');
$check(mb_strlen(Commerce::normalizeQuery(str_repeat('a', 500))) === Commerce::QUERY_MAX, 'Query is capped at QUERY_MAX');
$check(Commerce::normalizeQuery(['x']) === '', 'Non-scalar query is empty');
$check(Commerce::normalizeLimit(null) === 6 && Commerce::normalizeLimit(0) === 6 && Commerce::normalizeLimit('abc') === 6, 'Limit defaults to 6');
$check(Commerce::normalizeLimit(99) === 20 && Commerce::normalizeLimit(3) === 3, 'Limit is clamped to 1-20');

// Plain text.
$plain = Commerce::plainText($base['short_description'], 300);
$check($plain === 'Soft & breathable.', 'Plain text drops tags, shortcodes and scripts and decodes entities');
$long = Commerce::plainText($base['description'], 50);
$check(mb_strlen($long) === 50 && str_ends_with($long, '…') && str_starts_with($long, 'Care Wash cold.'), 'Plain text is capped with an ellipsis');

// Visibility.
$check(Commerce::isPublic(new StubProduct($base)), 'Published visible product is public');
$check(!Commerce::isPublic(new StubProduct(['status' => 'draft'] + $base)), 'Draft is not public');
$check(!Commerce::isPublic(new StubProduct(['status' => 'private'] + $base)), 'Private is not public');
$check(!Commerce::isPublic(new StubProduct(['catalog_visibility' => 'hidden'] + $base)), 'Hidden product is not public');
$check(!Commerce::isPublic(new StubProduct(['post_password' => 'pw'] + $base)), 'Password-protected product is not public');
$check(!Commerce::isPublic(new StubProduct(['type' => 'variation'] + $base)), 'Variations are not returned on their own');
$check(Commerce::isPublic(new StubProduct(['catalog_visibility' => 'catalog'] + $base)), 'Shop-only product can be read by id');
$check(!Commerce::isPublic(new StubProduct(['catalog_visibility' => 'catalog'] + $base), 'search'), 'Shop-only product is left out of search');
$check(Commerce::isPublic(new StubProduct(['catalog_visibility' => 'search'] + $base), 'search'), 'Search-only product is searchable');
$check(!Commerce::isPublic(null) && !Commerce::isPublic(false), 'Missing product is not public');

// Summary.
$summary = Commerce::summary(new StubProduct($base), $context);
$check(array_keys($summary) === ['id', 'name', 'url', 'price', 'regular_price', 'sale_price', 'currency', 'in_stock', 'image', 'sku', 'short_description'], 'Summary has exactly the documented keys');
$check($summary['id'] === 42 && $summary['name'] === 'Linen Shirt' && $summary['url'] === 'https://shop.test/product/linen-shirt/', 'Summary id, name and url');
$check($summary['price'] === 49.5 && $summary['regular_price'] === 59.0 && $summary['sale_price'] === 49.5 && $summary['currency'] === 'EUR', 'Summary prices are numbers with currency');
$check($summary['in_stock'] === true && $summary['image'] === 'https://shop.test/img-7.jpg' && $summary['sku'] === 'LIN-1', 'Summary stock, image and sku');
$noSale = Commerce::summary(new StubProduct(['sale_price' => '', 'image_id' => 0, 'in_stock' => false] + $base));
$check($noSale['sale_price'] === null && $noSale['image'] === '' && $noSale['in_stock'] === false && $noSale['currency'] === '', 'Empty sale price is null, missing image is empty');

// Detail.
$variations = [];
for ($i = 1; $i <= 30; $i++) {
    $variations[] = new StubProduct(['id' => 100 + $i, 'attributes' => ['pa_color' => $i % 2 ? 'blue' : '', 'size' => 'M'], 'price' => (string) (40 + $i), 'in_stock' => $i !== 2, 'sku' => "V{$i}"]);
}
$detail = Commerce::detail(new StubProduct($base), $variations, $context);
$check($detail['id'] === 42 && $detail['slug'] === 'linen-shirt' && $detail['type'] === 'variable', 'Detail includes the summary plus slug and type');
$check(mb_strlen($detail['description']) <= Commerce::DESCRIPTION_MAX && str_starts_with($detail['description'], 'Care Wash cold.'), 'Detail description is plain and capped');
$check($detail['categories'] === ['Cat 5', 'Cat 9'], 'Categories resolve through the context and skip invalid ids');
$check(count($detail['attributes']) === 2, 'Hidden non-variation attributes are left out');
$check($detail['attributes'][0] === ['name' => 'pa_color', 'label' => 'Colour', 'options' => ['Blue', 'Sand'], 'variation' => true], 'Variation attribute keeps its label and options');
$check($detail['attributes'][1]['label'] === 'Material' && $detail['attributes'][1]['options'] === ['Linen'], 'Fallback label and de-duplicated options');
$check(count($detail['variations']) === Commerce::VARIATIONS_MAX && $detail['variation_count'] === 30, 'Variations are capped but the count is real');
$check($detail['variations'][0] === ['id' => 101, 'attributes' => ['Colour' => 'blue', 'Size' => 'M'], 'price' => 41.0, 'in_stock' => true, 'sku' => 'V1'], 'Variation summary shape');
$check($detail['variations'][1]['attributes']['Colour'] === 'any' && $detail['variations'][1]['in_stock'] === false, 'Blank variation attribute means any');
$check($detail['average_rating'] === 4.67 && $detail['review_count'] === 3 && $detail['stock_status'] === 'instock' && $detail['stock_quantity'] === null, 'Rating, reviews and stock');
$check($detail['on_sale'] === true, 'On-sale flag');

$simple = Commerce::detail(new StubProduct(['type' => 'simple', 'children' => [], 'attributes' => [], 'category_ids' => [], 'stock_quantity' => '4'] + $base));
$check($simple['variations'] === [] && $simple['variation_count'] === 0 && $simple['categories'] === [] && $simple['stock_quantity'] === 4, 'Simple product has no variations and an integer stock quantity');

// Policy: only read tools live here.
$methods = array_map('strtolower', get_class_methods(Commerce::class));
foreach (['cart', 'checkout', 'pay', 'order', 'refund'] as $word) {
    $check(array_filter($methods, static fn (string $m): bool => str_contains($m, $word)) === [], "No {$word} tool in the commerce abilities");
}

echo "Commerce abilities: {$count} assertions passed\n";
