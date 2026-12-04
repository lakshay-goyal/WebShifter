<?php
/**
 * WooCommerce wiring for the GA4 ecommerce events.
 *
 * Prints one JSON data island per storefront page and enqueues
 * assets/ecommerce-events.js, which sends the events through
 * window.agencyTrack(). agencyTrack() already applies the consent gate, so
 * nothing is sent before the visitor allows the analytics category.
 */

declare(strict_types=1);

namespace Agency\Modules\Analytics;

if (!defined('ABSPATH')) {
    exit;
}

final class EcommerceTracking
{
    private const SESSION_KEY = 'agency_analytics_pending_add_to_cart';

    private const PENDING_LIMIT = 10;

    private const PRODUCT_MAP_LIMIT = 40;

    private string $assetUrl;

    private string $version;

    public function __construct(string $assetUrl, string $version)
    {
        $this->assetUrl = $assetUrl;
        $this->version = $version;
    }

    public static function available(): bool
    {
        return class_exists('WooCommerce') && function_exists('WC');
    }

    public function register(): void
    {
        add_action('woocommerce_add_to_cart', [$this, 'rememberFormAddToCart'], 20, 6);
        add_action('wp_enqueue_scripts', [$this, 'enqueue'], 20);
        add_action('wp_footer', [$this, 'printPayload'], 5);
    }

    public function enqueue(): void
    {
        if (!$this->isStorefrontRequest()) {
            return;
        }

        wp_enqueue_script(
            'agency-analytics-ecommerce',
            $this->assetUrl . 'assets/ecommerce-events.js',
            [],
            $this->version,
            ['in_footer' => true, 'strategy' => 'defer']
        );
    }

    /**
     * A classic product form (or ?add-to-cart= link) posts and reloads the
     * page, so the browser never sees an AJAX success event. Remember the line
     * in the WooCommerce session and emit it on the next rendered page.
     * AJAX and REST adds are reported by the browser script instead.
     *
     * @param mixed $variation
     * @param mixed $cartItemData
     */
    public function rememberFormAddToCart($cartItemKey, $productId, $quantity, $variationId = 0, $variation = [], $cartItemData = []): void
    {
        if ($this->isBackgroundRequest() || !function_exists('WC') || !isset(WC()->session) || !WC()->session) {
            return;
        }

        $product = function_exists('wc_get_product') ? wc_get_product((int) $variationId > 0 ? (int) $variationId : (int) $productId) : null;
        if (!is_object($product)) {
            return;
        }

        $pending = WC()->session->get(self::SESSION_KEY);
        $pending = is_array($pending) ? $pending : [];
        $pending[] = EcommerceEvents::item(EcommerceEvents::productData($product), (int) $quantity);
        WC()->session->set(self::SESSION_KEY, array_slice($pending, -self::PENDING_LIMIT));
    }

    public function printPayload(): void
    {
        if (!$this->isStorefrontRequest()) {
            return;
        }

        $currency = function_exists('get_woocommerce_currency') ? (string) get_woocommerce_currency() : '';
        $events = [];
        $products = [];

        foreach ($this->pullPendingAddToCart() as $item) {
            $events[] = ['name' => 'add_to_cart', 'params' => EcommerceEvents::cartEvent([$item], $currency)];
        }

        if (function_exists('is_product') && is_product()) {
            $product = function_exists('wc_get_product') ? wc_get_product((int) get_queried_object_id()) : null;
            if (is_object($product)) {
                $item = EcommerceEvents::item(EcommerceEvents::productData($product));
                $events[] = ['name' => 'view_item', 'params' => EcommerceEvents::viewItem($item, $currency)];
                $products[(string) $product->get_id()] = $item;
            }
        } elseif ($this->isCatalog()) {
            $items = [];
            foreach ($this->mainQueryProducts() as $product) {
                $item = EcommerceEvents::item(EcommerceEvents::productData($product));
                $items[] = $item;
                if (count($products) < self::PRODUCT_MAP_LIMIT) {
                    $products[(string) $product->get_id()] = $item;
                }
            }
            if ($items !== []) {
                [$listId, $listName] = EcommerceEvents::listContext($this->listContext());
                $events[] = ['name' => 'view_item_list', 'params' => EcommerceEvents::viewItemList($items, $listId, $listName)];
            }
        } elseif (function_exists('is_cart') && is_cart()) {
            $items = $this->cartItems();
            if ($items !== []) {
                $events[] = ['name' => 'view_cart', 'params' => EcommerceEvents::cartEvent($items, $currency)];
            }
        } elseif ($this->isCheckoutStart()) {
            $items = $this->cartItems();
            if ($items !== []) {
                $events[] = ['name' => 'begin_checkout', 'params' => EcommerceEvents::cartEvent($items, $currency)];
            }
        }

        $payload = EcommerceEvents::pagePayload($currency, $events, $products);
        echo EcommerceEvents::jsonScript(EcommerceEvents::SCRIPT_ID, $payload) . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON with HEX flags.
    }

    private function isStorefrontRequest(): bool
    {
        return !is_admin() && !$this->isBackgroundRequest() && !is_feed() && !is_embed();
    }

    private function isBackgroundRequest(): bool
    {
        if ((function_exists('wp_doing_ajax') && wp_doing_ajax()) || (defined('REST_REQUEST') && REST_REQUEST)) {
            return true;
        }
        if (function_exists('WC') && method_exists(WC(), 'is_rest_api_request') && WC()->is_rest_api_request()) {
            return true;
        }

        return function_exists('WC') && method_exists(WC(), 'is_store_api_request') && WC()->is_store_api_request();
    }

    private function isCatalog(): bool
    {
        return (function_exists('is_shop') && is_shop())
            || (function_exists('is_product_taxonomy') && is_product_taxonomy())
            || (is_search() && get_query_var('post_type') === 'product');
    }

    private function isCheckoutStart(): bool
    {
        if (!function_exists('is_checkout') || !is_checkout()) {
            return false;
        }
        if (function_exists('is_wc_endpoint_url') && (is_wc_endpoint_url('order-received') || is_wc_endpoint_url('order-pay'))) {
            return false;
        }

        return true;
    }

    /**
     * @return list<object>
     */
    private function mainQueryProducts(): array
    {
        global $wp_query;
        if (!isset($wp_query) || !is_object($wp_query) || !is_array($wp_query->posts ?? null)) {
            return [];
        }

        $products = [];
        foreach ($wp_query->posts as $post) {
            $id = is_object($post) ? (int) $post->ID : (int) $post;
            if (get_post_type($id) !== 'product') {
                continue;
            }
            $product = wc_get_product($id);
            if (is_object($product)) {
                $products[] = $product;
            }
            if (count($products) >= EcommerceEvents::LIST_LIMIT) {
                break;
            }
        }

        return $products;
    }

    /**
     * @return array<string, mixed>
     */
    private function listContext(): array
    {
        if (function_exists('is_product_taxonomy') && is_product_taxonomy()) {
            $term = get_queried_object();
            if (is_object($term) && isset($term->taxonomy, $term->slug)) {
                return ['taxonomy' => (string) $term->taxonomy, 'slug' => (string) $term->slug, 'name' => (string) ($term->name ?? '')];
            }
        }
        if (is_search()) {
            return ['search' => (string) get_search_query()];
        }

        return ['shop' => true];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function cartItems(): array
    {
        if (!isset(WC()->cart) || !WC()->cart) {
            return [];
        }

        $items = [];
        foreach (WC()->cart->get_cart() as $line) {
            $product = $line['data'] ?? null;
            if (!is_object($product)) {
                continue;
            }
            $items[] = EcommerceEvents::item(EcommerceEvents::productData($product), (int) ($line['quantity'] ?? 1), count($items));
        }

        return $items;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function pullPendingAddToCart(): array
    {
        if (!isset(WC()->session) || !WC()->session) {
            return [];
        }
        $pending = WC()->session->get(self::SESSION_KEY);
        if (!is_array($pending) || $pending === []) {
            return [];
        }
        WC()->session->set(self::SESSION_KEY, null);

        return array_values(array_filter($pending, 'is_array'));
    }
}
