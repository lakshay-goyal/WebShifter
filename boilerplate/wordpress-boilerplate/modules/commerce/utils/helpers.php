<?php
/**
 * Public commerce API.
 *
 * Global, guarded helpers for themes, patterns, shortcodes and other service
 * blocks. Every helper returns data or escaped component HTML; none of them
 * writes order data or assumes a specific theme.
 */

declare(strict_types=1);

use Agency\Modules\Commerce\Auth;
use Agency\Modules\Commerce\Cart;
use Agency\Modules\Commerce\Checkout;
use Agency\Modules\Commerce\Coupons;
use Agency\Modules\Commerce\Filters;
use Agency\Modules\Commerce\Money;
use Agency\Modules\Commerce\Orders;
use Agency\Modules\Commerce\ProductRepository;
use Agency\Modules\Commerce\Settings;
use Agency\Modules\Commerce\Templates;
use Agency\Modules\Commerce\Wishlist;

if (!defined('ABSPATH')) {
    exit;
}

if (!function_exists('agency_commerce_setting')) {
    function agency_commerce_setting(string $key, mixed $default = null): mixed
    {
        return Settings::get($key, $default);
    }
}

if (!function_exists('agency_commerce_money')) {
    /**
     * @param array<string, mixed> $overrides
     */
    function agency_commerce_money(float $amount, array $overrides = []): string
    {
        return Money::format($amount, $overrides);
    }
}

if (!function_exists('agency_commerce_pages')) {
    /**
     * @return array<string, string>
     */
    function agency_commerce_pages(): array
    {
        return Settings::pageUrls();
    }
}

if (!function_exists('agency_commerce_url')) {
    function agency_commerce_url(string $key): string
    {
        return Settings::pageUrls()[$key] ?? '';
    }
}

if (!function_exists('agency_commerce_product')) {
    /**
     * @return array<string, mixed>|null
     */
    function agency_commerce_product(int $productId): ?array
    {
        return ProductRepository::find($productId);
    }
}

if (!function_exists('agency_commerce_products')) {
    /**
     * @param array<string, mixed> $args
     * @return array{items:array<int,array<string,mixed>>,total:int,pages:int,page:int,per_page:int}
     */
    function agency_commerce_products(array $args = []): array
    {
        return ProductRepository::query($args);
    }
}

if (!function_exists('agency_commerce_filter_groups')) {
    /**
     * @return array<int, array<string, mixed>>
     */
    function agency_commerce_filter_groups(): array
    {
        return ProductRepository::filters();
    }
}

if (!function_exists('agency_commerce_filters')) {
    /**
     * @param array<string, mixed> $args
     * @return array{groups:array<int,array<string,mixed>>,active:array<int,array<string,string>>,sort:array<int,array<string,string>>,filters:array<string,mixed>,result_label:string,total:int,reset_url:string}
     */
    function agency_commerce_filters(array $args = []): array
    {
        $filters = Filters::fromRequest($args ?: null);
        $result = ProductRepository::query(Filters::queryArgs($filters));

        return [
            'groups' => ProductRepository::filters(),
            'active' => Filters::active($filters),
            'sort' => Filters::sortOptions(),
            'filters' => $filters,
            'result_label' => Filters::resultLabel((int) $result['total']),
            'total' => (int) $result['total'],
            'reset_url' => Filters::resetUrl(),
        ];
    }
}

if (!function_exists('agency_commerce_cart')) {
    /**
     * @return array<string, mixed>
     */
    function agency_commerce_cart(): array
    {
        return Cart::summary();
    }
}

if (!function_exists('agency_commerce_add_to_cart')) {
    /**
     * @param array<string, mixed> $variation
     * @param array<string, mixed> $cartItemData
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_add_to_cart(int $productId, int $quantity = 1, array $variation = [], array $cartItemData = []): array|\WP_Error
    {
        return Cart::add($productId, $quantity, $variation, $cartItemData);
    }
}

if (!function_exists('agency_commerce_update_cart')) {
    /**
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_update_cart(string $lineKey, int $quantity): array|\WP_Error
    {
        return Cart::update($lineKey, $quantity);
    }
}

if (!function_exists('agency_commerce_remove_cart')) {
    /**
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_remove_cart(string $lineKey): array|\WP_Error
    {
        return Cart::remove($lineKey);
    }
}

if (!function_exists('agency_commerce_clear_cart')) {
    /**
     * @return array<string, mixed>
     */
    function agency_commerce_clear_cart(): array
    {
        return Cart::clear();
    }
}

if (!function_exists('agency_commerce_apply_coupon')) {
    /**
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_apply_coupon(string $code): array|\WP_Error
    {
        return Coupons::apply($code);
    }
}

if (!function_exists('agency_commerce_remove_coupon')) {
    /**
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_remove_coupon(string $code): array|\WP_Error
    {
        return Coupons::remove($code);
    }
}

if (!function_exists('agency_commerce_wishlist')) {
    /**
     * @return array<string, mixed>
     */
    function agency_commerce_wishlist(): array
    {
        return Wishlist::summary();
    }
}

if (!function_exists('agency_commerce_wishlist_ids')) {
    /**
     * @return array<int, int>
     */
    function agency_commerce_wishlist_ids(): array
    {
        return Wishlist::ids();
    }
}

if (!function_exists('agency_commerce_wishlist_toggle')) {
    /**
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_wishlist_toggle(int $productId): array|\WP_Error
    {
        return Wishlist::toggle($productId);
    }
}

if (!function_exists('agency_commerce_login')) {
    /**
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_login(string $login, string $password, bool $remember = false): array|\WP_Error
    {
        return Auth::login($login, $password, $remember);
    }
}

if (!function_exists('agency_commerce_register')) {
    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|\WP_Error
     */
    function agency_commerce_register(array $data): array|\WP_Error
    {
        return Auth::register($data);
    }
}

if (!function_exists('agency_commerce_logout')) {
    /**
     * @return array<string, mixed>
     */
    function agency_commerce_logout(): array
    {
        return Auth::logout();
    }
}

if (!function_exists('agency_commerce_current_user')) {
    /**
     * @return array<string, mixed>|null
     */
    function agency_commerce_current_user(): ?array
    {
        return Auth::currentUser();
    }
}

if (!function_exists('agency_commerce_orders')) {
    /**
     * @return array{items:array<int,array<string,mixed>>,total:int,pages:int,page:int}
     */
    function agency_commerce_orders(int $limit = 10, int $page = 1): array
    {
        return Orders::customerOrders($limit, $page);
    }
}

if (!function_exists('agency_commerce_order')) {
    /**
     * @return array<string, mixed>|null
     */
    function agency_commerce_order(int $orderId, bool $enforceOwner = true): ?array
    {
        return Orders::find($orderId, $enforceOwner);
    }
}

if (!function_exists('agency_commerce_checkout')) {
    /**
     * @return array<string, mixed>
     */
    function agency_commerce_checkout(): array
    {
        return Checkout::state();
    }
}

if (!function_exists('agency_commerce_validate_checkout')) {
    /**
     * @param array<string, mixed> $fields
     * @return array{valid:bool,errors:array<string,string>}
     */
    function agency_commerce_validate_checkout(array $fields): array
    {
        return Checkout::validate($fields);
    }
}

if (!function_exists('agency_commerce_render')) {
    /**
     * Render a complete commerce section through the component package.
     *
     * @param array<string, mixed> $args
     */
    function agency_commerce_render(string $section, array $args = []): string
    {
        return Templates::render($section, $args);
    }
}

if (!function_exists('agency_commerce_product_card')) {
    /**
     * Render one product card from live product data.
     *
     * @param array<string, mixed> $overrides
     */
    function agency_commerce_product_card(int $productId, array $overrides = []): string
    {
        $product = ProductRepository::find($productId);
        if ($product === null || !function_exists('agency_component')) {
            return '';
        }

        return agency_component('product-card', Templates::productCardArgs($product, $overrides));
    }
}

if (!function_exists('agency_commerce_add_to_cart_form')) {
    /**
     * Render a small progressive-enhancement add-to-cart form for any product.
     *
     * @param array<string, mixed> $args
     */
    function agency_commerce_add_to_cart_form(int $productId, array $args = []): string
    {
        $product = ProductRepository::find($productId);
        if ($product === null) {
            return '';
        }

        $label = (string) ($args['label'] ?? ($product['add_to_cart']['text'] ?? __('Add to cart', 'agency-commerce')));
        $quantity = isset($args['quantity']) && is_numeric($args['quantity']) ? (int) $args['quantity'] : 1;
        $class = isset($args['class']) && is_scalar($args['class']) ? (string) $args['class'] : '';

        $html = '<form class="agency-commerce-add ' . esc_attr($class) . '" method="post" action="' . esc_url((string) $product['url']) . '" data-agency-commerce-add-to-cart>';
        $html .= '<input type="hidden" name="add-to-cart" value="' . esc_attr((string) $product['id']) . '">';
        $html .= '<input type="hidden" name="quantity" value="' . esc_attr((string) $quantity) . '">';
        $html .= '<button class="agency-commerce-add__button" type="submit">' . esc_html($label) . '</button>';
        $html .= '</form>';

        return $html;
    }
}

if (!function_exists('agency_commerce_is_woo_active')) {
    function agency_commerce_is_woo_active(): bool
    {
        return class_exists('\WooCommerce') || defined('WC_VERSION');
    }
}

if (!function_exists('agency_commerce_recommendations')) {
    function agency_commerce_recommendations(int $productId, int $limit = 4, string $strategy = 'related'): array
    {
        return \Agency\Modules\Commerce\Recommendations::products($productId, $limit, $strategy);
    }
}
if (!function_exists('agency_commerce_cross_sells')) {
    function agency_commerce_cross_sells(int $limit = 4): array
    {
        return \Agency\Modules\Commerce\Recommendations::forCart($limit);
    }
}
if (!function_exists('agency_commerce_variant')) {
    function agency_commerce_variant(int $productId, array $selection): ?array
    {
        return \Agency\Modules\Commerce\Variants::match($productId, $selection);
    }
}
if (!function_exists('agency_commerce_validate_form')) {
    function agency_commerce_validate_form(array $values, array $schema): array
    {
        return \Agency\Modules\Commerce\Validation::form($values, $schema);
    }
}
