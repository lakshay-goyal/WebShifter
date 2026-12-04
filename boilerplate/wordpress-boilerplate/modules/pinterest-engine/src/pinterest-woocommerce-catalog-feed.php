<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestEngine;
final class PinterestWooCommerceCatalogFeed
{
    /** Matches the agent's CatalogSnapshot bound; larger catalogs fail instead of truncating. */
    public const MAX_VARIANTS = 5000;
    public function __construct(
        private PinterestWorkspaceRepository $workspace,
    ) {}
    public function collect(string $tenant): array
    {
        if (!function_exists("wc_get_products")) {
            throw new \RuntimeException("WooCommerce is unavailable");
        }
        $evidence = $this->workspace->evidence();
        $products = [];
        $launch = [];
        $storefront = self::storefrontBaseUrl();
        $maxPages = intdiv(self::MAX_VARIANTS, 100);
        for ($page = 1; $page <= $maxPages + 1; $page++) {
            $batch = wc_get_products([
                "status" => "publish",
                "limit" => 100,
                "page" => $page,
                "paginate" => true,
            ]);
            if ($page > $maxPages && count($batch->products)) {
                throw new \RuntimeException(
                    "Catalog cap exceeded; no partial complete export produced",
                );
            }
            foreach ($batch->products as $parent) {
                $variants = $parent->is_type("variable")
                    ? array_map("wc_get_product", $parent->get_children())
                    : [$parent];
                foreach ($variants as $product) {
                    if (!$product || $product->get_price() === "") {
                        continue;
                    }
                    if (count($products) >= self::MAX_VARIANTS) {
                        throw new \RuntimeException(
                            "Variant cap exceeded; configure a larger adapter",
                        );
                    }
                    $image = wp_get_attachment_image_src(
                        $product->get_image_id() ?: $parent->get_image_id(),
                        "full",
                    );
                    if (!$image) {
                        continue;
                    }
                    $id = "woo_" . $product->get_id();
                    $supplied = $evidence["product_evidence"][$id] ?? [];
                    $categories = wp_get_post_terms(
                        $parent->get_id(),
                        "product_cat",
                        ["fields" => "names"],
                    );
                    $record = [
                        "product_id" => $id,
                        "title" => mb_substr($product->get_name(), 0, 90),
                        "category" => mb_substr(
                            is_array($categories) && count($categories)
                                ? $categories[0]
                                : "Uncategorized",
                            0,
                            80,
                        ),
                        "product_url" => self::storefrontUrl(
                            (string) $product->get_permalink(),
                            $storefront,
                        ),
                        "image_url" => $image[0],
                        "price" => (string) $product->get_price(),
                        "currency" => get_woocommerce_currency(),
                        "stock_quantity" =>
                            $product->get_stock_quantity() === null
                                ? null
                                : max(0, (int) $product->get_stock_quantity()),
                        "image_rights_verified" =>
                            ($supplied["image_rights_verified"] ?? false) ===
                            true,
                        "landing_page_verified_at" =>
                            $supplied["landing_page_verified_at"] ?? null,
                        "image_width" => $image[1],
                        "image_height" => $image[2],
                    ];
                    $products[] = $record;
                    $normal = $record;
                    unset(
                        $normal["stock_quantity"],
                        $normal["image_rights_verified"],
                        $normal["landing_page_verified_at"],
                    );
                    $normal["in_stock"] = self::inStock($product);
                    $normal["image_rights_confirmed"] =
                        $record["image_rights_verified"];
                    $facts = self::verifiedFacts($product, $parent);
                    $normal["verified_facts"] = $facts ?: new \stdClass();
                    $launch[] = $normal;
                }
            }
            if ($page >= $batch->max_num_pages) {
                break;
            }
        }
        $collected = gmdate("c");
        return [
            "tenant_id" => $tenant,
            "board_ids_by_category" =>
                (object) ($evidence["board_ids_by_category"] ?? []),
            "launch_setup_evidence" => $evidence["launch_setup_evidence"] ?? [],
            "launch_catalog" => [
                "tenant_id" => $tenant,
                "collected_at" => $collected,
                "source" => "woocommerce_plugin",
                "products" => $launch,
            ],
            "launch_research" => $evidence["launch_research"] ?? [],
            "premium_snapshot" => [
                "tenant_id" => $tenant,
                "collected_at" => $collected,
                "products" => $products,
                "keywords" => $evidence["keywords"] ?? [],
                "performance" => $evidence["performance"] ?? [],
                "orders" => $evidence["orders"] ?? [],
                "orders_coverage_complete" =>
                    ($evidence["orders_coverage_complete"] ?? false) === true,
                "setup_evidence" =>
                    (object) ($evidence["setup_evidence"] ?? []),
            ],
        ];
    }
    /** Backorders count as in stock; a stock status WooCommerce does not define stays unknown (null). */
    public static function inStock($product): ?bool
    {
        $status = (string) $product->get_stock_status();
        if ($status === "outofstock") {
            return false;
        }
        return in_array($status, ["instock", "onbackorder"], true)
            ? (bool) $product->is_in_stock()
            : null;
    }
    /** Headless storefront origin from the headless module, or '' when it is absent, off or unset. */
    public static function storefrontBaseUrl(): string
    {
        return class_exists("\\Agency\\Headless\\Plugin", false) &&
            method_exists("\\Agency\\Headless\\Plugin", "storefrontBaseUrl")
            ? \Agency\Headless\Plugin::storefrontBaseUrl()
            : "";
    }
    /** Swap the permalink's scheme, host and port for the storefront origin; path and query stay. */
    public static function storefrontUrl(string $permalink, string $origin): string
    {
        if ($origin === "") {
            return $permalink;
        }
        $parts = parse_url($permalink);
        if (!is_array($parts) || empty($parts["host"])) {
            return $permalink;
        }
        return rtrim($origin, "/") .
            ($parts["path"] ?? "/") .
            (isset($parts["query"]) ? "?" . $parts["query"] : "");
    }
    /** Merchant-entered facts only (brand, attributes); bounded like the agent contract. */
    public static function verifiedFacts($product, $parent): array
    {
        $facts = [];
        $add = static function (string $key, string $value) use (&$facts): void {
            $key = substr(
                trim((string) preg_replace("/[^a-z0-9]+/", "_", strtolower($key)), "_"),
                0,
                50,
            );
            $value = mb_substr(trim((string) preg_replace("/\\s+/", " ", $value)), 0, 200);
            if ($key !== "" && $value !== "" && !isset($facts[$key]) && count($facts) < 20) {
                $facts[$key] = $value;
            }
        };
        if (function_exists("wp_get_post_terms")) {
            $brands = wp_get_post_terms($parent->get_id(), "product_brand", [
                "fields" => "names",
            ]);
            if (is_array($brands) && count($brands)) {
                $add("brand", "Brand: " . $brands[0] . ".");
            }
        }
        foreach ((array) $product->get_attributes() as $name => $attribute) {
            $label = function_exists("wc_attribute_label")
                ? wc_attribute_label((string) $name, $product)
                : (string) $name;
            if (is_object($attribute) && method_exists($attribute, "get_visible")) {
                if (!$attribute->get_visible()) {
                    continue;
                }
                $values = $attribute->is_taxonomy() && function_exists("wc_get_product_terms")
                    ? wc_get_product_terms($product->get_id(), $attribute->get_name(), [
                        "fields" => "names",
                    ])
                    : $attribute->get_options();
                $value = implode(", ", array_map("strval", (array) $values));
            } else {
                $value = (string) $attribute;
                if (
                    str_starts_with((string) $name, "pa_") &&
                    function_exists("get_term_by") &&
                    ($term = get_term_by("slug", $value, (string) $name))
                ) {
                    $value = $term->name;
                }
            }
            if ($value !== "") {
                $add("attribute_" . $name, $label . ": " . $value . ".");
            }
        }
        return $facts;
    }
}
