<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestAgent;
final class PinterestWooCommerceCatalogFeed
{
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
        for ($page = 1; $page <= 6; $page++) {
            $batch = wc_get_products([
                "status" => "publish",
                "limit" => 100,
                "page" => $page,
                "paginate" => true,
            ]);
            if ($page === 6 && count($batch->products)) {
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
                    if (count($products) >= 500) {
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
                        "product_url" => $product->get_permalink(),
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
                    $normal["in_stock"] = $product->is_in_stock();
                    $normal["image_rights_confirmed"] =
                        $record["image_rights_verified"];
                    $normal["verified_facts"] = new \stdClass();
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
}
