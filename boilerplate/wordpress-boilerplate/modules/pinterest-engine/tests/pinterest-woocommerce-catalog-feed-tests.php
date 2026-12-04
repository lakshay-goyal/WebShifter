<?php
declare(strict_types=1);
// Run: php modules/pinterest-engine/tests/pinterest-woocommerce-catalog-feed-tests.php
// Catalog feed without WordPress: stock mapping, pagination past 500 variants, headless storefront links.
define("ABSPATH", __DIR__ . "/");
$GLOBALS["options"] = [];
$GLOBALS["config"] = ["headless" => []];
$GLOBALS["products"] = [];
$GLOBALS["queries"] = [];
function get_option($key, $default = [])
{
    return $GLOBALS["options"][$key] ?? $default;
}
function agency_config($module, $key = null, $default = null)
{
    return $GLOBALS["config"][$module][$key] ?? $default;
}
function agency_setting($module, $key, $default = null)
{
    return agency_config($module, $key, $default);
}
function add_action($name, $callback, $priority = 10, $args = 1) {}
function wp_get_attachment_image_src($id, $size)
{
    return $id ? ["https://cdn.example.com/" . $id . ".jpg", 1000, 1500] : false;
}
function wp_get_post_terms($id, $taxonomy, $args = [])
{
    return $taxonomy === "product_cat" ? ["Tables"] : [];
}
function get_woocommerce_currency()
{
    return "USD";
}
function wc_get_product($id)
{
    return $GLOBALS["products"][$id] ?? false;
}
/** Mirrors WooCommerce's paginated wc_get_products() result for published products. */
function wc_get_products(array $args)
{
    $GLOBALS["queries"][] = $args;
    $parents = array_values(array_filter($GLOBALS["products"], fn($item) => !$item->child));
    $offset = ($args["page"] - 1) * $args["limit"];
    return (object) [
        "products" => array_slice($parents, $offset, $args["limit"]),
        "max_num_pages" => max(1, (int) ceil(count($parents) / $args["limit"])),
    ];
}
final class FakeProduct
{
    public function __construct(
        public int $id,
        public string $status = "instock",
        public ?int $quantity = null,
        public array $children = [],
        public bool $child = false,
        public string $permalink = "",
    ) {}
    function get_id() { return $this->id; }
    function get_name() { return "Oak table " . $this->id; }
    function get_price() { return "120.00"; }
    function get_image_id() { return 900 + $this->id; }
    function get_stock_status() { return $this->status; }
    function get_stock_quantity() { return $this->quantity; }
    // WooCommerce: anything other than "outofstock" (including "onbackorder") is in stock.
    function is_in_stock() { return $this->status !== "outofstock"; }
    function is_type($type) { return $type === "variable" && $this->children !== []; }
    function get_children() { return $this->children; }
    function get_attributes() { return []; }
    function get_permalink()
    {
        return $this->permalink ?: "http://wp.example.test:8080/product/oak-table-" . $this->id . "/";
    }
}
function add_product(FakeProduct $product): FakeProduct
{
    return $GLOBALS["products"][$product->id] = $product;
}
require_once dirname(__DIR__) . "/src/pinterest-workspace-and-operation-factory.php";
require_once dirname(__DIR__) . "/src/pinterest-woocommerce-catalog-feed.php";
use Agency\Modules\PinterestEngine\PinterestWooCommerceCatalogFeed as Feed;
use Agency\Modules\PinterestEngine\PinterestWorkspaceRepository;
function ensure($condition, $name)
{
    if (!$condition) {
        throw new RuntimeException("FAILED: " . $name);
    }
    echo "PASS " . $name . "\n";
}
function collect(): array
{
    $GLOBALS["queries"] = [];
    return (new Feed(new PinterestWorkspaceRepository()))->collect("merchant-one");
}
function launchById(array $result): array
{
    return array_column($result["launch_catalog"]["products"], null, "product_id");
}

// Stock -------------------------------------------------------------------------------------
ensure(Feed::inStock(new FakeProduct(1, "instock")) === true, "in-stock status is in stock");
ensure(Feed::inStock(new FakeProduct(1, "outofstock", 0)) === false, "out-of-stock status is out of stock");
ensure(Feed::inStock(new FakeProduct(1, "onbackorder", 0)) === true, "backorder (continue selling) counts as in stock");
ensure(Feed::inStock(new FakeProduct(1, "onbackorder", null)) === true, "untracked backorder counts as in stock");
ensure(Feed::inStock(new FakeProduct(1, "")) === null, "missing stock status stays unknown");
ensure(Feed::inStock(new FakeProduct(1, "preorder")) === null, "custom stock status stays unknown");

add_product(new FakeProduct(1, "instock", 4));
add_product(new FakeProduct(2, "onbackorder", -3));
add_product(new FakeProduct(3, "preorder"));
add_product(new FakeProduct(4, "outofstock", 0));
$byId = launchById(collect());
ensure($byId["woo_1"]["in_stock"] === true, "feed: in stock");
ensure($byId["woo_2"]["in_stock"] === true, "feed: backorder in stock");
ensure($byId["woo_3"]["in_stock"] === null, "feed: unknown stays unknown, not in or out of stock");
ensure($byId["woo_4"]["in_stock"] === false, "feed: out of stock");
$premium = array_column(collect()["premium_snapshot"]["products"], null, "product_id");
ensure($premium["woo_2"]["stock_quantity"] === 0, "negative backorder quantity is clamped to zero");
ensure($premium["woo_3"]["stock_quantity"] === null, "untracked quantity stays null");
ensure(!array_key_exists("in_stock", $premium["woo_1"]), "premium records keep their own shape");

// Pagination beyond one 500-variant batch -----------------------------------------------------
$GLOBALS["products"] = [];
for ($id = 1; $id <= 700; $id++) {
    add_product(new FakeProduct($id));
}
add_product(new FakeProduct(99001, child: true));
add_product(new FakeProduct(99002, child: true));
$GLOBALS["products"][1]->children = [99001, 99002];
$result = collect();
$byId = launchById($result);
ensure(count($result["launch_catalog"]["products"]) === 701, "feed pages past 500 variants (701 collected)");
ensure(isset($byId["woo_99001"], $byId["woo_99002"], $byId["woo_700"]), "variations and the last page are included");
ensure(!isset($byId["woo_1"]), "variable parent is replaced by its variations");
ensure(count($GLOBALS["queries"]) === 7, "seven product pages requested");
ensure(count($result["premium_snapshot"]["products"]) === 701, "premium snapshot matches launch catalog");

// Headless storefront origin -----------------------------------------------------------------
$GLOBALS["products"] = [];
add_product(new FakeProduct(5));
add_product(new FakeProduct(6, permalink: "http://wp.example.test:8080/?product=oak&attribute_pa_finish=natural"));
ensure(Feed::storefrontBaseUrl() === "", "headless module absent: no storefront origin");
ensure(
    launchById(collect())["woo_5"]["product_url"] === "http://wp.example.test:8080/product/oak-table-5/",
    "headless module absent: permalink unchanged",
);
require_once dirname(__DIR__, 2) . "/headless/headless.php";
use Agency\Headless\Plugin as Headless;
$GLOBALS["config"]["headless"] = ["enabled" => true];
ensure(Feed::storefrontBaseUrl() === "", "storefront_base_url unset: no origin");
ensure(
    launchById(collect())["woo_5"]["product_url"] === "http://wp.example.test:8080/product/oak-table-5/",
    "storefront_base_url unset: permalink unchanged",
);
foreach (
    [
        "https://shop.example.com" => "https://shop.example.com",
        "https://shop.example.com/" => "https://shop.example.com",
        " HTTPS://Shop.Example.com:8443/ " => "https://shop.example.com:8443",
        "https://shop.example.com:443" => "https://shop.example.com",
        "http://shop.example.com" => "",
        "https://shop.example.com/path" => "",
        "https://shop.example.com/?a=1" => "",
        "https://shop.example.com?" => "",
        "https://shop.example.com/#top" => "",
        "https://u:p@shop.example.com" => "",
        "shop.example.com" => "",
        "//shop.example.com" => "",
        "javascript:alert(1)" => "",
    ]
    as $input => $expected
) {
    ensure(Headless::normalizeStorefrontBaseUrl($input) === $expected, "normalize " . var_export($input, true));
}
ensure(Headless::normalizeStorefrontBaseUrl(["https://x.example"]) === "", "non-string ignored");

$GLOBALS["config"]["headless"]["storefront_base_url"] = "https://shop.example.com/";
$byId = launchById(collect());
ensure(
    $byId["woo_5"]["product_url"] === "https://shop.example.com/product/oak-table-5/",
    "valid origin with trailing slash swaps scheme, host and port; path kept",
);
ensure(
    $byId["woo_6"]["product_url"] === "https://shop.example.com/?product=oak&attribute_pa_finish=natural",
    "query string kept",
);
$GLOBALS["config"]["headless"]["storefront_base_url"] = "http://shop.example.com";
ensure(
    launchById(collect())["woo_5"]["product_url"] === "http://wp.example.test:8080/product/oak-table-5/",
    "http origin rejected: permalink unchanged",
);
$GLOBALS["config"]["headless"]["storefront_base_url"] = "https://shop.example.com/shop";
ensure(
    launchById(collect())["woo_5"]["product_url"] === "http://wp.example.test:8080/product/oak-table-5/",
    "origin with a path rejected: permalink unchanged",
);
$GLOBALS["config"]["headless"] = ["enabled" => false, "storefront_base_url" => "https://shop.example.com"];
ensure(Feed::storefrontBaseUrl() === "", "headless disabled: storefront origin ignored");
ensure(Feed::storefrontUrl("not a url", "https://shop.example.com") === "not a url", "unparseable permalink left alone");
echo "OK pinterest-woocommerce-catalog-feed-tests\n";
