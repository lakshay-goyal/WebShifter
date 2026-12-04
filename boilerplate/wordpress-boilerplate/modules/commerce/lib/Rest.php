<?php
/**
 * commerce REST surface under agency/v1.
 *
 * Every mutating route has a real permission callback that checks a REST nonce
 * and, where required, the customer account or capability. Public catalogue
 * reads return published product data only.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Rest
{
    public static function register(): void
    {
        if (!function_exists('register_rest_route') || !Settings::bool('rest_enabled', true)) {
            return;
        }

        self::catalogueRoutes();
        self::cartRoutes();
        self::wishlistRoutes();
        self::authRoutes();
        self::accountRoutes();
        self::checkoutRoutes();
    }

    private static function catalogueRoutes(): void
    {
        register_rest_route('agency/v1', '/products', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'products'],
            'permission_callback' => [Permission::class, 'publicRead'],
            'args' => self::catalogueArgs(),
        ]);

        register_rest_route('agency/v1', '/search/suggest', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'searchSuggest'],
            'permission_callback' => [Permission::class, 'publicRead'],
            'args' => [
                'q' => [
                    'type' => 'string',
                    'required' => true,
                    'maxLength' => 500,
                    'sanitize_callback' => static fn ($value): string => Search::suggestTerm(is_string($value) ? $value : ''),
                ],
            ],
        ]);

        register_rest_route('agency/v1', '/products/filters', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'productFilters'],
            'permission_callback' => [Permission::class, 'publicRead'],
        ]);

        register_rest_route('agency/v1', '/products/(?P<id>\d+)', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'product'],
            'permission_callback' => [Permission::class, 'publicRead'],
            'args' => [
                'id' => ['type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint'],
            ],
        ]);

        register_rest_route('agency/v1', '/products/(?P<id>\d+)/related', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'relatedProducts'],
            'permission_callback' => [Permission::class, 'publicRead'],
            'args' => [
                'id' => ['type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint'],
                'limit' => ['type' => 'integer', 'default' => 4, 'sanitize_callback' => 'absint'],
            ],
        ]);
    }

    private static function cartRoutes(): void
    {
        register_rest_route('agency/v1', '/cart', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'cart'],
            'permission_callback' => [Permission::class, 'cartRead'],
        ]);

        register_rest_route('agency/v1', '/cart/items', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'cartAdd'],
            'permission_callback' => [Permission::class, 'cart'],
            'args' => [
                'product_id' => ['type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint'],
                'quantity' => ['type' => 'integer', 'default' => 1, 'sanitize_callback' => 'absint'],
                'variation_id' => ['type' => 'integer', 'default' => 0, 'sanitize_callback' => 'absint'],
                'variation' => ['type' => 'object', 'default' => []],
                'cart_item_data' => ['type' => 'object', 'default' => []],
            ],
        ]);

        register_rest_route('agency/v1', '/cart/items/(?P<key>[a-zA-Z0-9_-]+)', [
            [
                'methods' => \WP_REST_Server::EDITABLE,
                'callback' => [self::class, 'cartUpdate'],
                'permission_callback' => [Permission::class, 'cart'],
                'args' => [
                    'key' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field'],
                    'quantity' => ['type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint'],
                ],
            ],
            [
                'methods' => \WP_REST_Server::DELETABLE,
                'callback' => [self::class, 'cartRemove'],
                'permission_callback' => [Permission::class, 'cart'],
                'args' => [
                    'key' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field'],
                ],
            ],
        ]);

        register_rest_route('agency/v1', '/cart/clear', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'cartClear'],
            'permission_callback' => [Permission::class, 'cart'],
        ]);

        register_rest_route('agency/v1', '/cart/coupons', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'couponAdd'],
            'permission_callback' => [Permission::class, 'cart'],
            'args' => [
                'code' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field'],
            ],
        ]);

        register_rest_route('agency/v1', '/cart/coupons/(?P<code>[a-zA-Z0-9_-]+)', [
            'methods' => \WP_REST_Server::DELETABLE,
            'callback' => [self::class, 'couponRemove'],
            'permission_callback' => [Permission::class, 'cart'],
            'args' => [
                'code' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field'],
            ],
        ]);
    }

    private static function wishlistRoutes(): void
    {
        register_rest_route('agency/v1', '/wishlist', [
            [
                'methods' => \WP_REST_Server::READABLE,
                'callback' => [self::class, 'wishlist'],
                'permission_callback' => [Permission::class, 'wishlistRead'],
            ],
            [
                'methods' => \WP_REST_Server::CREATABLE,
                'callback' => [self::class, 'wishlistToggle'],
                'permission_callback' => [Permission::class, 'wishlist'],
                'args' => [
                    'product_id' => ['type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint'],
                    'action' => ['type' => 'string', 'default' => 'toggle', 'enum' => ['toggle', 'add', 'remove']],
                ],
            ],
            [
                'methods' => \WP_REST_Server::DELETABLE,
                'callback' => [self::class, 'wishlistClear'],
                'permission_callback' => [Permission::class, 'wishlist'],
            ],
        ]);

        register_rest_route('agency/v1', '/wishlist/(?P<id>\d+)', [
            'methods' => \WP_REST_Server::DELETABLE,
            'callback' => [self::class, 'wishlistRemove'],
            'permission_callback' => [Permission::class, 'wishlist'],
            'args' => [
                'id' => ['type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint'],
            ],
        ]);
    }

    private static function authRoutes(): void
    {
        register_rest_route('agency/v1', '/auth/nonce', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'authNonce'],
            'permission_callback' => [Permission::class, 'publicRead'],
        ]);

        register_rest_route('agency/v1', '/auth/login', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'login'],
            'permission_callback' => [Permission::class, 'auth'],
            'args' => [
                'login' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field'],
                'password' => ['type' => 'string', 'required' => true],
                'remember' => ['type' => 'boolean', 'default' => false],
            ],
        ]);

        register_rest_route('agency/v1', '/auth/register', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'registerAccount'],
            'permission_callback' => [Permission::class, 'auth'],
            'args' => [
                'email' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_email'],
                'password' => ['type' => 'string', 'required' => true],
                'password_confirm' => ['type' => 'string', 'default' => ''],
                'username' => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_user'],
                'name' => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                'first_name' => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                'last_name' => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                'phone' => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                'terms' => ['type' => 'boolean', 'default' => false],
            ],
        ]);

        register_rest_route('agency/v1', '/auth/logout', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'logout'],
            'permission_callback' => [Permission::class, 'accountWrite'],
        ]);

        register_rest_route('agency/v1', '/auth/lost-password', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'lostPassword'],
            'permission_callback' => [Permission::class, 'auth'],
            'args' => [
                'email' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_email'],
            ],
        ]);

        register_rest_route('agency/v1', '/auth/reset-password', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'resetPassword'],
            'permission_callback' => [Permission::class, 'auth'],
            'args' => [
                'key' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field'],
                'login' => ['type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field'],
                'password' => ['type' => 'string', 'required' => true],
                'password_confirm' => ['type' => 'string', 'default' => ''],
            ],
        ]);
    }

    private static function accountRoutes(): void
    {
        register_rest_route('agency/v1', '/account', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'account'],
            'permission_callback' => [Permission::class, 'accountRead'],
        ]);

        register_rest_route('agency/v1', '/account/orders', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'orders'],
            'permission_callback' => [Permission::class, 'accountRead'],
            'args' => [
                'page' => ['type' => 'integer', 'default' => 1, 'sanitize_callback' => 'absint'],
                'per_page' => ['type' => 'integer', 'default' => 10, 'sanitize_callback' => 'absint'],
            ],
        ]);

        register_rest_route('agency/v1', '/account/orders/(?P<id>\d+)', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'order'],
            'permission_callback' => [Permission::class, 'accountRead'],
            'args' => [
                'id' => ['type' => 'integer', 'required' => true, 'sanitize_callback' => 'absint'],
            ],
        ]);

        register_rest_route('agency/v1', '/account/downloads', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'downloads'],
            'permission_callback' => [Permission::class, 'accountRead'],
        ]);

        register_rest_route('agency/v1', '/account/addresses', [
            [
                'methods' => \WP_REST_Server::READABLE,
                'callback' => [self::class, 'addresses'],
                'permission_callback' => [Permission::class, 'accountRead'],
            ],
            [
                'methods' => \WP_REST_Server::CREATABLE,
                'callback' => [self::class, 'saveAddress'],
                'permission_callback' => [Permission::class, 'accountWrite'],
                'args' => [
                    'type' => ['type' => 'string', 'default' => 'billing', 'enum' => ['billing', 'shipping']],
                    'address' => ['type' => 'object', 'required' => true],
                ],
            ],
        ]);
    }

    private static function checkoutRoutes(): void
    {
        register_rest_route('agency/v1', '/checkout', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [self::class, 'checkout'],
            'permission_callback' => [Permission::class, 'checkout'],
        ]);

        register_rest_route('agency/v1', '/checkout/validate', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [self::class, 'validateCheckout'],
            'permission_callback' => [Permission::class, 'checkout'],
            'args' => [
                'fields' => ['type' => 'object', 'required' => true],
            ],
        ]);
    }

    // -----------------------------------------------------------------------
    // Catalogue
    // -----------------------------------------------------------------------

    public static function products(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $query = self::catalogueRequest($request);

        return self::respond(ProductRepository::query($query));
    }

    /** Search-as-you-type: a few products and categories for the header search. */
    public static function searchSuggest(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $response = new \WP_REST_Response(Search::suggest((string) $request->get_param('q')), 200);
        // Public catalogue data only; let browsers and CDNs absorb repeat keystrokes.
        $response->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=240');

        return $response;
    }

    public static function product(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $product = ProductRepository::find((int) $request->get_param('id'));
        if ($product === null) {
            return Permission::error('agency_product_missing', __('That product could not be found.', 'agency-commerce'), 404);
        }

        $product['related'] = ProductRepository::related((int) $product['id'], 4);

        return self::respond($product);
    }

    public static function relatedProducts(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $id = (int) $request->get_param('id');
        if (ProductRepository::find($id) === null) {
            return Permission::error('agency_product_missing', __('That product could not be found.', 'agency-commerce'), 404);
        }

        return self::respond([
            'items' => ProductRepository::related($id, (int) $request->get_param('limit')),
        ]);
    }

    public static function productFilters(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $filters = Filters::fromRequest($request->get_query_params());
        $result = ProductRepository::query(Filters::queryArgs($filters));

        return self::respond([
            'groups' => ProductRepository::filters(),
            'active' => Filters::active($filters),
            'sort' => Filters::sortOptions(),
            'filters' => $filters,
            'result_label' => Filters::resultLabel((int) $result['total']),
            'total' => (int) $result['total'],
            'reset_url' => Filters::resetUrl(),
        ]);
    }

    // -----------------------------------------------------------------------
    // Cart
    // -----------------------------------------------------------------------

    public static function cart(): \WP_REST_Response|\WP_Error
    {
        return self::respond(Cart::summary());
    }

    public static function cartAdd(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $variation = $request->get_param('variation');
        $variation = is_array($variation) ? $variation : [];
        $variationId = (int) $request->get_param('variation_id');
        if ($variationId > 0) {
            $variation['variation_id'] = $variationId;
        }

        return self::respond(Cart::add(
            (int) $request->get_param('product_id'),
            (int) $request->get_param('quantity'),
            $variation,
            (array) $request->get_param('cart_item_data')
        ));
    }

    public static function cartUpdate(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Cart::update(
            (string) $request->get_param('key'),
            (int) $request->get_param('quantity')
        ));
    }

    public static function cartRemove(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Cart::remove((string) $request->get_param('key')));
    }

    public static function cartClear(): \WP_REST_Response|\WP_Error
    {
        return self::respond(Cart::clear());
    }

    public static function couponAdd(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Coupons::apply((string) $request->get_param('code')));
    }

    public static function couponRemove(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Coupons::remove((string) $request->get_param('code')));
    }

    // -----------------------------------------------------------------------
    // Wishlist
    // -----------------------------------------------------------------------

    public static function wishlist(): \WP_REST_Response|\WP_Error
    {
        return self::respond(Wishlist::summary());
    }

    public static function wishlistToggle(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $productId = (int) $request->get_param('product_id');
        $action = (string) $request->get_param('action');

        $result = match ($action) {
            'add' => Wishlist::add($productId),
            'remove' => Wishlist::remove($productId),
            default => Wishlist::toggle($productId),
        };

        return self::respond($result);
    }

    public static function wishlistRemove(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Wishlist::remove((int) $request->get_param('id')));
    }

    public static function wishlistClear(): \WP_REST_Response|\WP_Error
    {
        return self::respond(Wishlist::clear());
    }

    // -----------------------------------------------------------------------
    // Auth
    // -----------------------------------------------------------------------

    public static function authNonce(): \WP_REST_Response|\WP_Error
    {
        return self::respond([
            'nonce' => function_exists('wp_create_nonce') ? wp_create_nonce('wp_rest') : '',
        ]);
    }

    public static function login(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Auth::login(
            (string) $request->get_param('login'),
            (string) $request->get_param('password'),
            (bool) $request->get_param('remember')
        ));
    }

    public static function registerAccount(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Auth::register([
            'email' => $request->get_param('email'),
            'password' => $request->get_param('password'),
            'password_confirm' => $request->get_param('password_confirm'),
            'username' => $request->get_param('username'),
            'name' => $request->get_param('name'),
            'first_name' => $request->get_param('first_name'),
            'last_name' => $request->get_param('last_name'),
            'phone' => $request->get_param('phone'),
            'terms' => $request->get_param('terms'),
        ]));
    }

    public static function logout(): \WP_REST_Response|\WP_Error
    {
        return self::respond(Auth::logout());
    }

    public static function lostPassword(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Auth::lostPassword((string) $request->get_param('email')));
    }

    public static function resetPassword(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Auth::resetPassword([
            'key' => $request->get_param('key'),
            'login' => $request->get_param('login'),
            'password' => $request->get_param('password'),
            'password_confirm' => $request->get_param('password_confirm'),
        ]));
    }

    // -----------------------------------------------------------------------
    // Account
    // -----------------------------------------------------------------------

    public static function account(): \WP_REST_Response|\WP_Error
    {
        return self::respond([
            'user' => Auth::currentUser(),
            'stats' => Orders::stats(),
            'wishlist' => Wishlist::summary(),
            'addresses' => Orders::addresses(),
            'urls' => Settings::pageUrls(),
        ]);
    }

    public static function orders(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        return self::respond(Orders::customerOrders(
            (int) $request->get_param('per_page'),
            (int) $request->get_param('page')
        ));
    }

    public static function order(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $order = Orders::find((int) $request->get_param('id'), true);
        if ($order === null) {
            return Permission::error('agency_order_missing', __('That order could not be found.', 'agency-commerce'), 404);
        }

        return self::respond($order);
    }

    public static function downloads(): \WP_REST_Response|\WP_Error
    {
        return self::respond(['items' => Orders::downloads()]);
    }

    public static function addresses(): \WP_REST_Response|\WP_Error
    {
        return self::respond(Orders::addresses());
    }

    public static function saveAddress(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $address = $request->get_param('address');
        if (!is_array($address)) {
            return Permission::error('agency_address_missing', __('Enter an address.', 'agency-commerce'), 400);
        }

        return self::respond(Orders::saveAddress($address, (string) $request->get_param('type')));
    }

    // -----------------------------------------------------------------------
    // Checkout
    // -----------------------------------------------------------------------

    public static function checkout(): \WP_REST_Response|\WP_Error
    {
        return self::respond(Checkout::state());
    }

    public static function validateCheckout(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $fields = $request->get_param('fields');
        if (!is_array($fields)) {
            return Permission::error('agency_checkout_fields', __('No checkout fields were sent.', 'agency-commerce'), 400);
        }

        return self::respond(Checkout::validate($fields));
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    /**
     * @return array<string, array<string, mixed>>
     */
    private static function catalogueArgs(): array
    {
        return [
            'search' => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
            'category' => ['default' => []],
            'tag' => ['default' => []],
            'attribute' => ['type' => 'object', 'default' => []],
            'min_price' => ['type' => 'number', 'default' => 0],
            'max_price' => ['type' => 'number', 'default' => 0],
            'rating' => ['type' => 'number', 'default' => 0],
            'stock' => ['type' => 'string', 'default' => '', 'enum' => ['', 'in_stock', 'out_of_stock']],
            'on_sale' => ['type' => 'boolean', 'default' => false],
            'featured' => ['type' => 'boolean', 'default' => false],
            'orderby' => ['type' => 'string', 'default' => 'featured'],
            'order' => ['type' => 'string', 'default' => '', 'enum' => ['', 'ASC', 'DESC']],
            'page' => ['type' => 'integer', 'default' => 1, 'sanitize_callback' => 'absint'],
            'per_page' => ['type' => 'integer', 'default' => 0, 'sanitize_callback' => 'absint'],
            'include' => ['type' => 'array', 'default' => []],
            'exclude' => ['type' => 'array', 'default' => []],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private static function catalogueRequest(\WP_REST_Request $request): array
    {
        $attribute = $request->get_param('attribute');
        if (is_string($attribute)) {
            $decoded = json_decode($attribute, true);
            $attribute = is_array($decoded) ? $decoded : [];
        }

        $min = $request->get_param('min_price');
        $max = $request->get_param('max_price');
        $rating = $request->get_param('rating');

        return [
            'search' => (string) $request->get_param('search'),
            'category' => $request->get_param('category'),
            'tag' => $request->get_param('tag'),
            'attribute' => is_array($attribute) ? $attribute : [],
            'min_price' => is_numeric($min) && (float) $min > 0 ? (float) $min : null,
            'max_price' => is_numeric($max) && (float) $max > 0 ? (float) $max : null,
            'rating' => is_numeric($rating) && (float) $rating > 0 ? (float) $rating : null,
            'stock' => (string) $request->get_param('stock'),
            'on_sale' => (bool) $request->get_param('on_sale'),
            'featured' => (bool) $request->get_param('featured'),
            'orderby' => (string) $request->get_param('orderby'),
            'order' => (string) $request->get_param('order'),
            'page' => max(1, (int) $request->get_param('page')),
            'per_page' => (int) $request->get_param('per_page') > 0 ? (int) $request->get_param('per_page') : Settings::int('catalog_page_size', 12),
            'include' => (array) $request->get_param('include'),
            'exclude' => (array) $request->get_param('exclude'),
        ];
    }

    private static function respond(mixed $result): \WP_REST_Response|\WP_Error
    {
        if (is_wp_error($result)) {
            return $result;
        }

        $payload = is_array($result) ? $result : ['data' => $result];

        return function_exists('agency_json')
            ? agency_json($payload)
            : new \WP_REST_Response($payload, 200);
    }
}
