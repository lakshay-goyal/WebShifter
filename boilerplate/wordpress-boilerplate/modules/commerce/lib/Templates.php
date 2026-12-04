<?php
/**
 * Domain-to-component adapters.
 *
 * These methods are the bridge between the commerce services and the Agency UI
 * component package. An application can render a complete section with one
 * call and then tune only the values it needs:
 *
 *     echo agency_commerce_render('product-detail', ['id' => 42]);
 *
 * No HTML is duplicated here: every method maps normalised domain data onto a
 * component manifest, so themes and blocks can restyle the result without
 * changing business logic.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Templates
{
    public static function render(string $section, array $args = []): string
    {
        return match ($section) {
            'announcement', 'announcement-bar' => self::announcement($args),
            'footer', 'site-footer' => self::footer($args),
            'product', 'product-detail' => self::productDetail((int) ($args['id'] ?? 0), $args),
            'product-grid', 'grid' => self::productGrid($args, $args),
            'filters', 'product-filters' => self::filters($args),
            'toolbar', 'shop-toolbar' => self::toolbar($args),
            'cart', 'cart-drawer' => self::cartDrawer($args),
            'order-summary', 'summary' => self::orderSummary($args),
            'checkout', 'checkout-form' => self::checkoutForm($args),
            'account', 'account-nav' => self::accountNav($args),
            'auth', 'auth-form' => self::authForm($args),
            'wishlist' => self::wishlist($args),
            'orders', 'order-list' => self::orders($args),
            'reviews' => self::reviews((int) ($args['id'] ?? 0), $args),
            'categories', 'category-nav' => self::categoryNav($args),
            'related' => self::related((int) ($args['id'] ?? 0), $args),
            default => '',
        };
    }

    public static function announcement(array $overrides = []): string
    {
        if (!Settings::bool('announcement_enabled', false) && empty($overrides['force'])) {
            return '';
        }

        $threshold = Settings::float('free_shipping_threshold', 0);
        $message = Settings::string('announcement_text', '');
        if ($threshold <= 0) {
            $message = str_replace(' over {threshold}', '', $message);
            $message = Settings::interpolate($message, ['threshold' => '']);
        } else {
            $message = Settings::interpolate($message, ['threshold' => Money::format($threshold)]);
        }

        $url = Settings::string('announcement_url', '');
        if ($url === '') {
            $url = Settings::pageUrls()['shop'];
        }

        $toneSetting = Settings::string('announcement_tone', 'contrast');
        $variant = in_array($toneSetting, ['soft', 'outline'], true) ? $toneSetting : 'solid';
        $tone = in_array($toneSetting, ['soft', 'outline'], true) ? 'contrast' : $toneSetting;

        return self::component('announcement-bar', array_replace([
            'variant' => $variant,
            'tone' => $tone,
            'dismissible' => true,
            'sticky' => false,
            'align' => 'center',
            'message' => $message,
            'linkLabel' => Settings::string('announcement_label', ''),
            'linkUrl' => $url,
            'closeLabel' => __('Dismiss announcement', 'agency-commerce'),
        ], $overrides));
    }

    public static function footer(array $overrides = []): string
    {
        $brand = Settings::brandName();
        $support = function_exists('agency_config') ? (string) agency_config('core', 'support_email', '') : '';
        $columns = self::footerColumns();
        $legal = self::menuLinks(Settings::string('footer_legal_menu_location', 'legal'), [
            ['label' => __('Privacy', 'agency-commerce'), 'url' => Settings::pageUrls()['home']],
            ['label' => __('Terms', 'agency-commerce'), 'url' => Settings::termsUrl()],
        ]);

        $social = (array) apply_filters('agency_commerce_footer_social', [
            ['label' => 'Instagram', 'url' => '#', 'icon' => 'share'],
            ['label' => 'Facebook', 'url' => '#', 'icon' => 'share'],
        ]);

        $payments = [];
        foreach (Checkout::gateways() as $gateway) {
            $payments[] = ['label' => $gateway['title'], 'icon' => 'credit-card'];
        }

        return self::component('site-footer', array_replace([
            'variant' => 'columns',
            'showBrand' => true,
            'showNewsletter' => true,
            'showSocial' => $social !== [],
            'showPayments' => $payments !== [],
            'showLegal' => $legal !== [],
            'showLocale' => false,
            'dark' => false,
            'showBackToTop' => true,
            'brandName' => $brand,
            'brandText' => (string) get_bloginfo('description'),
            'logoUrl' => '',
            'columns' => $columns,
            'newsletterTitle' => __('Join the list', 'agency-commerce'),
            'newsletterText' => __('First access to new arrivals and private sales.', 'agency-commerce'),
            'newsletterAction' => (string) apply_filters('agency_commerce_newsletter_action', '#'),
            'newsletterPlaceholder' => __('Email address', 'agency-commerce'),
            'newsletterLabel' => __('Subscribe', 'agency-commerce'),
            'social' => $social,
            'payments' => $payments,
            'legal' => $legal,
            'copyright' => sprintf('© %s %s', date_i18n('Y'), $brand),
            'localeLabel' => __('Language', 'agency-commerce'),
            'localeOptions' => [],
            'backToTopLabel' => __('Back to top', 'agency-commerce'),
            'contactEmail' => $support,
            'contactPhone' => '',
        ], $overrides));
    }

    public static function productCardArgs(array $product, array $overrides = []): array
    {
        if ($product === []) {
            return [];
        }

        $ratingCount = (int) ($product['review_count'] ?? 0);
        $badge = is_array($product['badge'] ?? null) ? $product['badge'] : [];
        $stock = '';
        if (!empty($product['low_stock']) && isset($product['stock_quantity'])) {
            $stock = sprintf(
                /* translators: %d: remaining stock quantity. */
                _n('Only %d left', 'Only %d left', (int) $product['stock_quantity'], 'agency-commerce'),
                (int) $product['stock_quantity']
            );
        }

        $args = [
            'variant' => 'marketplace',
            'state' => !empty($product['in_stock']) ? 'default' : 'out-of-stock',
            'mediaRatio' => Settings::string('product_image_ratio', '4 / 3'),
            'showWishlist' => Settings::bool('enable_wishlist', true),
            'wishlistPressed' => Wishlist::has((int) ($product['id'] ?? 0)),
            'showRating' => Settings::bool('enable_reviews', true) && (float) ($product['rating'] ?? 0) > 0,
            'ratingValue' => (float) ($product['rating'] ?? 0),
            'ctaIcon' => 'cart',
            'url' => (string) ($product['url'] ?? ''),
            'title' => (string) ($product['name'] ?? ''),
            'imageSrc' => (string) ($product['image']['src'] ?? ''),
            'imageId' => (int) ($product['image']['id'] ?? 0),
            // First gallery image fades in on hover (Shopify ProductCard parity).
            'hoverImageId' => self::cardHoverImageId($product),
            'imageAlt' => (string) ($product['image']['alt'] ?? ($product['name'] ?? '')),
            'badgeLabel' => (string) ($badge['label'] ?? ''),
            'badgeTone' => (string) ($badge['tone'] ?? 'sale'),
            'badgeVariant' => 'solid',
            'ratingCount' => $ratingCount > 0
                ? sprintf(
                    /* translators: %s: number of ratings. */
                    _n('%s rating', '%s ratings', $ratingCount, 'agency-commerce'),
                    number_format_i18n($ratingCount)
                )
                : '',
            'ratingCountShort' => $ratingCount > 0 ? number_format_i18n($ratingCount) : '',
            'priceCurrent' => (string) ($product['price_formatted'] ?? ''),
            'priceValue' => Money::raw((float) ($product['display_price'] ?? 0)),
            'priceCompare' => !empty($product['on_sale']) ? (string) ($product['regular_formatted'] ?? '') : '',
            'priceCompareValue' => !empty($product['on_sale']) ? Money::raw((float) ($product['regular_price'] ?? 0)) : '',
            'priceOff' => (string) ($product['discount_label'] ?? ''),
            'delivery' => (string) ($product['delivery'] ?? ''),
            'stock' => $stock,
            'ctaLabel' => (string) ($product['add_to_cart']['text'] ?? __('Add to cart', 'agency-commerce')),
            'ctaUrl' => (string) ($product['add_to_cart']['url'] ?? ''),
            'notifyLabel' => __('Notify me', 'agency-commerce'),
            'wishlistLabel' => sprintf(
                /* translators: %s: product name. */
                __('Save %s to wishlist', 'agency-commerce'),
                (string) ($product['name'] ?? '')
            ),
            // Reserved renderer key: emitted as data-product-id on the root so
            // the progressive-enhancement script can target the wishlist.
            'data' => ['product-id' => (string) ($product['id'] ?? '')],
        ];

        return array_replace($args, $overrides);
    }

    /** First gallery attachment that differs from the featured image, or 0. */
    private static function cardHoverImageId(array $product): int
    {
        $primary = (int) ($product['image']['id'] ?? 0);
        foreach ((array) ($product['gallery'] ?? []) as $image) {
            $id = is_array($image) ? (int) ($image['id'] ?? 0) : 0;
            if ($id > 0 && $id !== $primary) {
                return $id;
            }
        }

        return 0;
    }

    public static function productDetail(int $productId, array $overrides = []): string
    {
        $product = ProductRepository::find($productId);
        if ($product === null) {
            return '';
        }

        $gallery = [];
        if (is_array($product['image'] ?? null)) {
            $gallery[] = ['src' => (string) $product['image']['src'], 'alt' => (string) $product['image']['alt']];
        }
        foreach ((array) ($product['gallery'] ?? []) as $image) {
            if (!is_array($image) || ($image['src'] ?? '') === '') {
                continue;
            }
            $gallery[] = ['src' => (string) $image['src'], 'alt' => (string) ($image['alt'] ?? '')];
        }
        $gallery = array_values(array_unique($gallery, SORT_REGULAR));

        $badges = [];
        if (is_array($product['badge'] ?? null) && ($product['badge']['label'] ?? '') !== '') {
            $badges[] = [
                'label' => (string) $product['badge']['label'],
                'tone' => (string) ($product['badge']['tone'] ?? 'sale'),
                'variant' => 'solid',
            ];
        }

        $variants = [];
        foreach ((array) ($product['attributes'] ?? []) as $attribute) {
            if (!is_array($attribute) || empty($attribute['variation'])) {
                continue;
            }
            $name = (string) ($attribute['name'] ?? '');
            $options = [];
            foreach ((array) ($attribute['options'] ?? []) as $option) {
                $value = sanitize_title((string) $option);
                $options[] = ['value' => $value, 'label' => (string) $option];
            }
            if ($options === []) {
                continue;
            }
            $label = (string) ($attribute['label'] ?? $name);
            $variants[] = [
                'legend' => $label,
                'name' => 'attribute_' . sanitize_title($name),
                'type' => preg_match('/colou?r/i', $label) === 1 ? 'swatches' : 'chips',
                'options' => $options,
            ];
        }

        $specs = [];
        foreach ((array) ($product['attributes'] ?? []) as $attribute) {
            if (!is_array($attribute) || empty($attribute['options'])) {
                continue;
            }
            $specs[] = [
                'label' => (string) ($attribute['label'] ?? ''),
                'value' => implode(', ', array_map('strval', (array) $attribute['options'])),
            ];
        }
        if (($product['sku'] ?? '') !== '') {
            array_unshift($specs, ['label' => __('SKU', 'agency-commerce'), 'value' => (string) $product['sku']]);
        }

        $tabs = [];
        if (($product['description'] ?? '') !== '' || ($product['short_description'] ?? '') !== '') {
            $tabs[] = [
                'id' => 'description',
                'label' => __('Description', 'agency-commerce'),
                'content' => wp_kses_post((string) ($product['description'] ?: $product['short_description'])),
            ];
        }
        if ($specs !== []) {
            $rows = '';
            foreach ($specs as $spec) {
                $rows .= '<tr><th scope="row">' . esc_html($spec['label']) . '</th><td>' . esc_html($spec['value']) . '</td></tr>';
            }
            $tabs[] = [
                'id' => 'details',
                'label' => __('Details', 'agency-commerce'),
                'content' => '<table class="agency-commerce-specs"><tbody>' . $rows . '</tbody></table>',
            ];
        }
        $breadcrumbs = [
            ['label' => __('Home', 'agency-commerce'), 'url' => Settings::pageUrls()['home']],
            ['label' => __('Shop', 'agency-commerce'), 'url' => Settings::pageUrls()['shop']],
        ];
        $primaryCategory = (array) ($product['categories'][0] ?? []);
        if ($primaryCategory !== []) {
            $breadcrumbs[] = ['label' => (string) $primaryCategory['name'], 'url' => (string) $primaryCategory['url']];
        }
        $breadcrumbs[] = ['label' => (string) $product['name'], 'url' => (string) $product['url']];

        $trust = [];
        if (Settings::string('delivery_note', '') !== '') {
            $trust[] = ['icon' => 'truck', 'label' => ProductRepository::deliveryNote()];
        }
        if (Settings::string('returns_note', '') !== '') {
            $trust[] = ['icon' => 'refresh', 'label' => Settings::string('returns_note', '')];
        }
        if (Settings::string('dispatch_note', '') !== '') {
            $trust[] = ['icon' => 'clock', 'label' => Settings::string('dispatch_note', '')];
        }

        $stockLabel = !empty($product['in_stock'])
            ? __('In stock', 'agency-commerce')
            : __('Out of stock', 'agency-commerce');

        return self::component('product-detail', array_replace([
            'variant' => 'split',
            'mediaPosition' => 'start',
            'showBreadcrumbs' => true,
            'showRating' => Settings::bool('enable_reviews', true) && (float) ($product['rating'] ?? 0) > 0,
            'showSku' => true,
            'showShortDescription' => true,
            'showVariants' => $variants !== [],
            'showQuantity' => true,
            'showTrust' => $trust !== [],
            'showTabs' => $tabs !== [],
            'stickyPurchase' => false,
            'state' => !empty($product['in_stock']) ? (($product['on_sale'] ?? false) ? 'sale' : 'default') : 'out-of-stock',
            'ratingValue' => (float) ($product['rating'] ?? 0),
            'ratingCount' => number_format_i18n((int) ($product['review_count'] ?? 0)),
            'quantity' => 1,
            'min' => 1,
            'max' => isset($product['stock_quantity']) && $product['stock_quantity'] !== null
                ? max(1, (int) $product['stock_quantity'])
                : 999,
            'productId' => (int) $product['id'],
            'formAction' => (string) $product['url'],
            'breadcrumbs' => $breadcrumbs,
            'title' => (string) $product['name'],
            'brand' => (string) ($primaryCategory['name'] ?? ''),
            'sku' => (string) ($product['sku'] ?? ''),
            'url' => (string) $product['url'],
            'priceCurrent' => (string) ($product['price_formatted'] ?? ''),
            'priceValue' => Money::raw((float) ($product['display_price'] ?? 0)),
            'priceCompare' => !empty($product['on_sale']) ? (string) ($product['regular_formatted'] ?? '') : '',
            'priceCompareValue' => !empty($product['on_sale']) ? Money::raw((float) ($product['regular_price'] ?? 0)) : '',
            'priceOff' => (string) ($product['discount_label'] ?? ''),
            'priceNote' => Money::includesTax()
                ? __('Including tax', 'agency-commerce')
                : __('Excluding tax', 'agency-commerce'),
            'shortDescription' => wp_kses_post((string) ($product['short_description'] ?? '')),
            'gallery' => $gallery,
            'variants' => $variants,
            'badges' => $badges,
            'stockLabel' => $stockLabel,
            'stockStatus' => !empty($product['in_stock']) ? 'in-stock' : 'out-of-stock',
            'ctaLabel' => (string) ($product['add_to_cart']['text'] ?? __('Add to cart', 'agency-commerce')),
            'ctaMode' => 'form',
            'quantityLabel' => __('Quantity', 'agency-commerce'),
            'wishlistPressed' => Wishlist::has((int) $product['id']),
            'showWishlist' => Settings::bool('enable_wishlist', true),
            'wishlistLabel' => __('Save to wishlist', 'agency-commerce'),
            'trust' => $trust,
            'tabs' => $tabs,
            'relatedTitle' => __('You may also like', 'agency-commerce'),
            'relatedUrl' => Filters::url(['category' => array_map(static fn (array $term): string => (string) $term['slug'], (array) ($product['categories'] ?? []))]),
        ], $overrides));
    }

    public static function productSpotlight(int $productId, array $overrides = []): string
    {
        $product = ProductRepository::find($productId);
        if ($product === null) {
            return '';
        }

        $gallery = [];
        foreach (array_merge([$product['image'] ?? null], (array) ($product['gallery'] ?? [])) as $image) {
            if (!is_array($image) || ($image['src'] ?? '') === '') {
                continue;
            }
            $gallery[] = [
                'src' => (string) $image['src'],
                'alt' => (string) ($image['alt'] ?? ''),
                'width' => (int) ($image['width'] ?? 0) ?: null,
                'height' => (int) ($image['height'] ?? 0) ?: null,
            ];
        }
        $features = [];
        foreach ((array) ($product['attributes'] ?? []) as $attribute) {
            if (!is_array($attribute) || empty($attribute['options'])) {
                continue;
            }
            $features[] = [
                'title' => (string) ($attribute['label'] ?? ''),
                'description' => esc_html(implode(', ', array_map('strval', (array) $attribute['options']))),
            ];
        }
        $badges = [];
        if (is_array($product['badge'] ?? null) && ($product['badge']['label'] ?? '') !== '') {
            $badges[] = [
                'label' => (string) $product['badge']['label'],
                'tone' => (string) ($product['badge']['tone'] ?? 'sale'),
                'variant' => 'solid',
            ];
        }

        return self::component('product-spotlight', array_replace([
            'variant' => 'split',
            'mediaPosition' => 'start',
            'eyebrow' => (string) ($product['categories'][0]['name'] ?? ''),
            'title' => (string) $product['name'],
            'description' => wp_kses_post((string) ($product['short_description'] ?? '')),
            'gallery' => $gallery,
            'features' => $features,
            'badges' => $badges,
            'priceCurrent' => (string) ($product['price_formatted'] ?? ''),
            'priceCurrentValue' => Money::raw((float) ($product['display_price'] ?? 0)),
            'priceCompare' => !empty($product['on_sale']) ? (string) ($product['regular_formatted'] ?? '') : '',
            'priceCompareValue' => !empty($product['on_sale']) ? Money::raw((float) ($product['regular_price'] ?? 0)) : '',
            'priceOff' => (string) ($product['discount_label'] ?? ''),
            'priceNote' => Money::includesTax()
                ? __('Including tax', 'agency-commerce')
                : __('Excluding tax', 'agency-commerce'),
            'actionMode' => 'link',
            'actionLabel' => __('View product', 'agency-commerce'),
            'actionUrl' => (string) $product['url'],
        ], $overrides));
    }

    public static function productGrid(array $query = [], array $overrides = []): string
    {
        if (isset($overrides['products']) && is_array($overrides['products'])) {
            $products = $overrides['products'];
            $total = count($products);
        } else {
            $result = ProductRepository::query($query);
            $products = array_map([self::class, 'productCardArgs'], $result['items']);
            $total = (int) $result['total'];
        }

        $heading = (string) ($overrides['heading'] ?? '');
        if ($heading === '' && function_exists('woocommerce_page_title') && function_exists('is_shop') && is_shop()) {
            $heading = (string) woocommerce_page_title(false);
        }
        if ($heading === '') {
            $heading = __('Products', 'agency-commerce');
        }

        return self::component('product-grid', array_replace([
            'variant' => 'grid',
            'columns' => 4,
            'showHeading' => true,
            'showSubheading' => true,
            'showAction' => false,
            'showResultCount' => true,
            'heading' => $heading,
            'subheading' => Filters::resultLabel($total),
            'actionLabel' => '',
            'actionUrl' => '',
            'products' => $products,
            'emptyTitle' => __('No products found', 'agency-commerce'),
            'emptyText' => __('Try removing a filter or searching for a broader term.', 'agency-commerce'),
            'emptyActionLabel' => __('Clear filters', 'agency-commerce'),
            'emptyActionUrl' => Filters::resetUrl(),
            'footerNote' => '',
        ], $overrides));
    }

    public static function filters(array $overrides = []): string
    {
        $filters = Filters::fromRequest();
        $result = ProductRepository::query(Filters::queryArgs($filters));
        $groups = [];

        foreach (ProductRepository::filters() as $group) {
            if (!is_array($group)) {
                continue;
            }
            $id = (string) ($group['id'] ?? '');
            $options = [];
            foreach ((array) ($group['options'] ?? []) as $option) {
                if (!is_array($option)) {
                    continue;
                }
                $value = (string) ($option['value'] ?? '');
                $selected = match (true) {
                    $id === 'category' => in_array($value, (array) ($filters['category'] ?? []), true),
                    $id === 'rating' => (string) ($filters['rating'] ?? '') === $value,
                    $id === 'stock' => (string) ($filters['stock'] ?? '') === $value || ($value === 'on_sale' && !empty($filters['on_sale'])),
                    str_starts_with($id, 'attribute_') => in_array($value, (array) ($filters['attribute'][(string) ($group['name'] ?? '')] ?? []), true),
                    default => false,
                };
                $options[] = $option + ['selected' => $selected];
            }

            $groups[] = [
                'id' => $id,
                'label' => (string) ($group['label'] ?? ''),
                'type' => (string) ($group['type'] ?? 'checkbox'),
                'name' => (string) ($group['name'] ?? $id),
                'options' => $options,
                'min' => (float) ($group['min'] ?? 0),
                'max' => (float) ($group['max'] ?? 0),
                'step' => (float) ($group['step'] ?? 1),
                'minLabel' => (string) ($group['minLabel'] ?? ''),
                'maxLabel' => (string) ($group['maxLabel'] ?? ''),
                'selectedMin' => (string) ($filters['min_price'] ?? ''),
                'selectedMax' => (string) ($filters['max_price'] ?? ''),
            ];
        }

        $sortOptions = [];
        foreach (Filters::sortOptions() as $option) {
            $sortOptions[] = $option + ['selected' => (string) ($filters['orderby'] ?? 'featured') === (string) $option['value']];
        }

        $hiddenFields = [];
        if ((string) ($filters['search'] ?? '') !== '') {
            $hiddenFields[] = ['name' => 's', 'value' => (string) $filters['search']];
        }
        if ((string) ($filters['orderby'] ?? 'featured') !== 'featured') {
            $hiddenFields[] = ['name' => 'orderby', 'value' => (string) $filters['orderby']];
        }
        if (isset($_GET['view']) && is_scalar($_GET['view'])) {
            $hiddenFields[] = ['name' => 'view', 'value' => sanitize_key((string) $_GET['view'])];
        }

        return self::component('product-filters', array_replace([
            'layout' => 'sidebar',
            'collapsible' => true,
            'showCounts' => true,
            'showPrice' => true,
            'showRating' => true,
            'showStock' => true,
            'showCategories' => true,
            'showAttributes' => true,
            'showActive' => true,
            'showSort' => false,
            'openFirst' => true,
            'sticky' => false,
            'actionUrl' => Filters::resetUrl(),
            'heading' => __('Filters', 'agency-commerce'),
            'resultLabel' => Filters::resultLabel((int) $result['total']),
            'groups' => $groups,
            'active' => Filters::active($filters),
            'clearUrl' => Filters::resetUrl(),
            'applyLabel' => __('Apply filters', 'agency-commerce'),
            'clearLabel' => __('Clear all', 'agency-commerce'),
            'sortLabel' => __('Sort by', 'agency-commerce'),
            'sortOptions' => $sortOptions,
            'hiddenFields' => $hiddenFields,
            'emptyLabel' => __('No filters available', 'agency-commerce'),
        ], $overrides));
    }

    public static function toolbar(array $overrides = []): string
    {
        $filters = Filters::fromRequest();
        $result = ProductRepository::query(Filters::queryArgs($filters));
        $sortOptions = [];
        foreach (Filters::sortOptions() as $option) {
            $sortOptions[] = $option + ['selected' => (string) ($filters['orderby'] ?? 'featured') === (string) $option['value']];
        }

        $view = isset($_GET['view']) && $_GET['view'] === 'list' ? 'list' : 'grid';

        $hiddenFields = [];
        foreach ((array) ($filters['category'] ?? []) as $value) {
            $hiddenFields[] = ['name' => 'category[]', 'value' => (string) $value];
        }
        foreach ((array) ($filters['tag'] ?? []) as $value) {
            $hiddenFields[] = ['name' => 'tag[]', 'value' => (string) $value];
        }
        $hiddenKeys = ['min_price' => 'min_price', 'max_price' => 'max_price', 'rating' => 'rating', 'stock' => 'stock', 'search' => 's'];
        foreach ($hiddenKeys as $filterKey => $inputName) {
            if (($filters[$filterKey] ?? '') !== '' && $filters[$filterKey] !== null) {
                $hiddenFields[] = ['name' => $inputName, 'value' => (string) $filters[$filterKey]];
            }
        }
        if (!empty($filters['on_sale'])) {
            $hiddenFields[] = ['name' => 'on_sale', 'value' => '1'];
        }
        foreach ((array) ($filters['attribute'] ?? []) as $taxonomy => $values) {
            foreach ((array) $values as $value) {
                $hiddenFields[] = ['name' => (string) $taxonomy . '[]', 'value' => (string) $value];
            }
        }

        return self::component('shop-toolbar', array_replace([
            'sticky' => false,
            'showCount' => true,
            'showSort' => true,
            'showView' => true,
            'showActive' => true,
            'showFiltersButton' => true,
            'resultLabel' => Filters::resultLabel((int) $result['total']),
            'sortLabel' => __('Sort by', 'agency-commerce'),
            'sortOptions' => $sortOptions,
            'view' => $view,
            'viewOptions' => [
                ['value' => 'grid', 'label' => __('Grid', 'agency-commerce'), 'icon' => 'grid', 'selected' => $view === 'grid', 'url' => Filters::url(['view' => 'grid'])],
                ['value' => 'list', 'label' => __('List', 'agency-commerce'), 'icon' => 'list', 'selected' => $view === 'list', 'url' => Filters::url(['view' => 'list'])],
            ],
            'hiddenFields' => $hiddenFields,
            'active' => Filters::active($filters),
            'filtersUrl' => Filters::url(['filters' => 'open']),
            'filtersLabel' => __('Filters', 'agency-commerce'),
            'clearUrl' => Filters::resetUrl(),
            'clearLabel' => __('Clear', 'agency-commerce'),
        ], $overrides));
    }

    public static function cartDrawer(array $overrides = []): string
    {
        $cart = Cart::summary();
        $items = [];
        foreach ((array) $cart['items'] as $item) {
            $items[] = self::cartItemArgs($item);
        }

        $itemCount = (int) ($cart['item_count'] ?? 0);

        return self::component('cart-drawer', array_replace([
            'variant' => 'drawer',
            'position' => 'end',
            'open' => false,
            'showContinue' => true,
            'showCoupon' => Settings::bool('coupons_enabled', true),
            'showShippingNote' => true,
            'showProgress' => !empty($cart['free_shipping']['enabled']),
            'stickyFooter' => true,
            'title' => __('Your bag', 'agency-commerce'),
            'closeLabel' => __('Close cart', 'agency-commerce'),
            'items' => $items,
            'itemCount' => sprintf(
                /* translators: %s: number of cart items. */
                _n('%s item', '%s items', $itemCount, 'agency-commerce'),
                number_format_i18n($itemCount)
            ),
            'subtotalLabel' => __('Subtotal', 'agency-commerce'),
            'subtotal' => (string) ($cart['subtotal'] ?? ''),
            'discountLabel' => __('Discount', 'agency-commerce'),
            'discount' => (float) ($cart['discount_raw'] ?? 0) > 0 ? (string) ($cart['discount'] ?? '') : '',
            'shippingLabel' => __('Shipping', 'agency-commerce'),
            'shipping' => (float) ($cart['shipping_raw'] ?? 0) > 0 ? (string) ($cart['shipping'] ?? '') : '',
            'taxLabel' => __('Tax', 'agency-commerce'),
            'tax' => (float) ($cart['tax_raw'] ?? 0) > 0 ? (string) ($cart['tax'] ?? '') : '',
            'totalLabel' => __('Total', 'agency-commerce'),
            'total' => (string) ($cart['total'] ?? ''),
            'checkoutLabel' => __('Checkout', 'agency-commerce'),
            'checkoutUrl' => (string) ($cart['urls']['checkout'] ?? ''),
            'cartUrl' => (string) ($cart['urls']['cart'] ?? ''),
            'continueLabel' => __('Continue shopping', 'agency-commerce'),
            'continueUrl' => (string) ($cart['urls']['shop'] ?? ''),
            'couponLabel' => __('Discount code', 'agency-commerce'),
            'couponNonce' => function_exists('wp_nonce_field') ? wp_nonce_field('woocommerce-cart', 'woocommerce-cart-nonce', true, false) : '',
            'couponPlaceholder' => __('Enter code', 'agency-commerce'),
            'couponValue' => '',
            'couponAction' => __('Apply', 'agency-commerce'),
            'shippingNote' => __('Shipping and taxes are calculated at checkout.', 'agency-commerce'),
            'emptyTitle' => __('Your bag is empty', 'agency-commerce'),
            'emptyText' => __('Add something you love and it will appear here.', 'agency-commerce'),
            'emptyActionLabel' => __('Start shopping', 'agency-commerce'),
            'emptyActionUrl' => (string) ($cart['urls']['shop'] ?? ''),
            'freeShippingMessage' => (string) ($cart['free_shipping']['message'] ?? ''),
            'progressValue' => (int) ($cart['free_shipping']['progress'] ?? 0),
            'coupons' => (array) ($cart['coupons'] ?? []),
        ], $overrides));
    }

    public static function cartItemArgs(array $item): array
    {
        return [
            'variant' => 'row',
            'state' => (string) ($item['state'] ?? 'default'),
            'lineKey' => (string) ($item['line_key'] ?? ''),
            'quantity' => (int) ($item['quantity'] ?? 1),
            'min' => (int) ($item['min'] ?? 1),
            'max' => (int) ($item['max'] ?? 999),
            'savedForLater' => false,
            'options' => (array) ($item['options'] ?? []),
            'showQuantitySelector' => true,
            'title' => (string) ($item['name'] ?? ''),
            'url' => (string) ($item['url'] ?? ''),
            'imageSrc' => (string) ($item['image']['src'] ?? ''),
            'imageAlt' => (string) ($item['image']['alt'] ?? ($item['name'] ?? '')),
            'variantText' => '',
            'unitPrice' => (string) ($item['unit_price'] ?? ''),
            'priceCurrent' => (string) ($item['price_current'] ?? ''),
            'priceValue' => (string) ($item['price_value'] ?? ''),
            'priceCompare' => (string) ($item['price_compare'] ?? ''),
            'priceOff' => (string) ($item['price_off'] ?? ''),
            'delivery' => (string) ($item['delivery'] ?? ''),
            'note' => '',
            'quantityPrefix' => __('Qty', 'agency-commerce'),
            'quantityLabel' => __('Quantity', 'agency-commerce'),
            'saveLabel' => __('Save for later', 'agency-commerce'),
            'removeLabel' => sprintf(
                /* translators: %s: product name. */
                __('Remove %s from cart', 'agency-commerce'),
                (string) ($item['name'] ?? '')
            ),
        ];
    }

    public static function orderSummary(array $overrides = []): string
    {
        $cart = Cart::summary();
        $items = [];
        foreach ((array) $cart['items'] as $item) {
            $items[] = [
                'name' => (string) ($item['name'] ?? ''),
                'url' => (string) ($item['url'] ?? ''),
                'image' => $item['image'] ?? null,
                'quantity' => (int) ($item['quantity'] ?? 1),
                'total' => (string) ($item['price_current'] ?? ''),
                'options' => (array) ($item['options'] ?? []),
            ];
        }

        return self::component('order-summary', array_replace([
            'mode' => 'checkout',
            'showItems' => true,
            'showCoupon' => Settings::bool('coupons_enabled', true),
            'showTax' => true,
            'showShipping' => true,
            'showDiscount' => (float) ($cart['discount_raw'] ?? 0) > 0,
            'showTotal' => true,
            'showNote' => true,
            'collapsible' => false,
            'title' => __('Order summary', 'agency-commerce'),
            'items' => $items,
            'itemCount' => (string) ($cart['item_count'] ?? 0),
            'subtotalLabel' => __('Subtotal', 'agency-commerce'),
            'subtotal' => (string) ($cart['subtotal'] ?? ''),
            'discountLabel' => __('Discount', 'agency-commerce'),
            'discount' => (float) ($cart['discount_raw'] ?? 0) > 0 ? (string) ($cart['discount'] ?? '') : '',
            'shippingLabel' => __('Shipping', 'agency-commerce'),
            'shipping' => (float) ($cart['shipping_raw'] ?? 0) > 0 ? (string) ($cart['shipping'] ?? '') : '',
            'taxLabel' => __('Tax', 'agency-commerce'),
            'tax' => (float) ($cart['tax_raw'] ?? 0) > 0 ? (string) ($cart['tax'] ?? '') : '',
            'totalLabel' => __('Total', 'agency-commerce'),
            'total' => (string) ($cart['total'] ?? ''),
            'savings' => (string) ($cart['savings'] ?? ''),
            'note' => __('Shipping and taxes are calculated at checkout.', 'agency-commerce'),
            'checkoutLabel' => __('Checkout', 'agency-commerce'),
            'checkoutUrl' => (string) ($cart['urls']['checkout'] ?? ''),
            'editUrl' => (string) ($cart['urls']['cart'] ?? ''),
            'editLabel' => __('Edit bag', 'agency-commerce'),
            'couponLabel' => __('Discount code', 'agency-commerce'),
            'couponNonce' => function_exists('wp_nonce_field') ? wp_nonce_field('woocommerce-cart', 'woocommerce-cart-nonce', true, false) : '',
            'couponPlaceholder' => __('Enter code', 'agency-commerce'),
            'couponAction' => __('Apply', 'agency-commerce'),
            'coupons' => (array) ($cart['coupons'] ?? []),
        ], $overrides));
    }

    public static function checkoutForm(array $overrides = []): string
    {
        if (!Checkout::available()) {
            return '';
        }

        $state = Checkout::state();
        $groups = [];

        $labels = [
            'billing' => __('Contact and billing', 'agency-commerce'),
            'shipping' => __('Delivery address', 'agency-commerce'),
            'account' => __('Account', 'agency-commerce'),
            'order' => __('Order notes', 'agency-commerce'),
        ];

        foreach ((array) ($state['fields'] ?? []) as $group => $fields) {
            if (!is_array($fields) || $fields === []) {
                continue;
            }
            $normalized = [];
            foreach ($fields as $field) {
                if (!is_array($field)) {
                    continue;
                }
                $class = (array) ($field['class'] ?? []);
                $normalized[] = [
                    'name' => (string) ($field['key'] ?? ''),
                    'label' => (string) ($field['label'] ?? ''),
                    'type' => (string) ($field['type'] ?? 'text'),
                    'required' => !empty($field['required']),
                    'placeholder' => (string) ($field['placeholder'] ?? ''),
                    'autocomplete' => (string) ($field['autocomplete'] ?? ''),
                    'options' => (array) ($field['options'] ?? []),
                    'value' => (string) ($field['value'] ?? ''),
                    'width' => in_array('form-row-wide', $class, true) ? 'full' : 'half',
                    'description' => (string) ($field['description'] ?? ''),
                ];
            }
            $groups[] = [
                'id' => (string) $group,
                'title' => $labels[$group] ?? ucfirst((string) $group),
                'fields' => $normalized,
            ];
        }

        $summary = [
            ['label' => __('Subtotal', 'agency-commerce'), 'value' => (string) ($state['cart']['subtotal'] ?? ''), 'emphasis' => false],
        ];
        if ((float) ($state['cart']['discount_raw'] ?? 0) > 0) {
            $summary[] = ['label' => __('Discount', 'agency-commerce'), 'value' => '-' . (string) ($state['cart']['discount'] ?? ''), 'emphasis' => false];
        }
        if ((float) ($state['cart']['shipping_raw'] ?? 0) > 0) {
            $summary[] = ['label' => __('Shipping', 'agency-commerce'), 'value' => (string) ($state['cart']['shipping'] ?? ''), 'emphasis' => false];
        }
        if ((float) ($state['cart']['tax_raw'] ?? 0) > 0) {
            $summary[] = ['label' => __('Tax', 'agency-commerce'), 'value' => (string) ($state['cart']['tax'] ?? ''), 'emphasis' => false];
        }
        $summary[] = ['label' => __('Total', 'agency-commerce'), 'value' => (string) ($state['cart']['total'] ?? ''), 'emphasis' => true];

        return self::component('checkout-form', array_replace([
            'variant' => 'two-column',
            'step' => 'contact',
            'showContact' => true,
            'showShipping' => !empty($state['shipping_required']),
            'showPayment' => !empty($state['payment_required']),
            'showOrderReview' => true,
            'showTerms' => !empty($state['terms']['required']) || ($state['terms']['url'] ?? '') !== '',
            'showNewsletter' => Settings::bool('checkout_newsletter_opt_in', false),
            'expressCheckout' => false,
            'requirePhone' => Settings::bool('checkout_phone_required', false),
            'actionUrl' => (string) ($state['urls']['checkout'] ?? ''),
            'checkoutNonce' => function_exists('wp_nonce_field')
                ? wp_nonce_field('woocommerce-process_checkout', 'woocommerce-process-checkout-nonce', true, false)
                : '',
            'method' => 'post',
            'heading' => __('Checkout', 'agency-commerce'),
            'subheading' => __('Complete your order securely.', 'agency-commerce'),
            'groups' => $groups,
            'gateways' => (array) ($state['gateways'] ?? []),
            'steps' => (array) ($state['steps'] ?? []),
            'termsLabel' => (string) ($state['terms']['label'] ?? ''),
            'termsUrl' => (string) ($state['terms']['url'] ?? ''),
            'termsRequired' => !empty($state['terms']['required']),
            'submitLabel' => __('Place order', 'agency-commerce'),
            'backUrl' => (string) ($state['urls']['cart'] ?? ''),
            'backLabel' => __('Return to bag', 'agency-commerce'),
            'summaryRows' => $summary,
            'orderItems' => array_map(static function (array $item): array {
                return [
                    'name' => (string) ($item['name'] ?? ''),
                    'image' => $item['image'] ?? null,
                    'quantity' => (int) ($item['quantity'] ?? 1),
                    'total' => (string) ($item['price_current'] ?? ''),
                ];
            }, (array) ($state['cart']['items'] ?? [])),
            'couponEnabled' => Settings::bool('coupons_enabled', true),
            'couponLabel' => __('Discount code', 'agency-commerce'),
            'couponPlaceholder' => __('Enter code', 'agency-commerce'),
            'couponAction' => __('Apply', 'agency-commerce'),
            'loginUrl' => Auth::loginUrl(),
            'loginLabel' => __('Already have an account? Sign in', 'agency-commerce'),
            'guestAllowed' => !empty($state['guest_allowed']),
            'orderNoteLabel' => __('Order note', 'agency-commerce'),
            'orderNotePlaceholder' => __('Add a delivery note (optional)', 'agency-commerce'),
        ], $overrides));
    }

    public static function authForm(array $overrides = []): string
    {
        $mode = (string) ($overrides['mode'] ?? 'login');
        $action = match ($mode) {
            'register' => function_exists('wp_registration_url') ? wp_registration_url() : Auth::registerUrl(),
            'lost', 'lost-password' => Auth::lostPasswordUrl(),
            default => Auth::loginUrl(),
        };

        return self::component('auth-form', array_replace([
            'mode' => $mode,
            'variant' => 'card',
            'showRemember' => true,
            'showForgot' => true,
            'showSocial' => false,
            'showTerms' => $mode === 'register' && Auth::termsRequired(),
            'showName' => $mode === 'register',
            'showPhone' => false,
            'showPasswordConfirm' => $mode === 'register',
            'requireTerms' => $mode === 'register' && Auth::termsRequired(),
            'actionUrl' => $action,
            'method' => 'post',
            'title' => match ($mode) {
                'register' => __('Create an account', 'agency-commerce'),
                'lost', 'lost-password' => __('Reset your password', 'agency-commerce'),
                default => __('Welcome back', 'agency-commerce'),
            },
            'subtitle' => match ($mode) {
                'register' => __('Save addresses, track orders and keep a wishlist.', 'agency-commerce'),
                'lost', 'lost-password' => __('We will email you a secure reset link.', 'agency-commerce'),
                default => __('Sign in to continue to your account.', 'agency-commerce'),
            },
            'emailLabel' => __('Email address', 'agency-commerce'),
            'passwordLabel' => __('Password', 'agency-commerce'),
            'nameLabel' => __('Full name', 'agency-commerce'),
            'phoneLabel' => __('Phone', 'agency-commerce'),
            'rememberLabel' => __('Remember me', 'agency-commerce'),
            'forgotLabel' => __('Forgot password?', 'agency-commerce'),
            'forgotUrl' => Auth::lostPasswordUrl(),
            'submitLabel' => match ($mode) {
                'register' => __('Create account', 'agency-commerce'),
                'lost', 'lost-password' => __('Send reset link', 'agency-commerce'),
                default => __('Sign in', 'agency-commerce'),
            },
            'registerLabel' => __('Create an account', 'agency-commerce'),
            'registerUrl' => Auth::registerUrl(),
            'loginLabel' => __('Sign in', 'agency-commerce'),
            'loginUrl' => Auth::loginUrl(),
            'socialLabel' => __('Or continue with', 'agency-commerce'),
            'social' => (array) apply_filters('agency_commerce_auth_social', []),
            'termsLabel' => __('I agree to the terms and privacy policy.', 'agency-commerce'),
            'termsUrl' => Auth::termsUrl(),
            'notice' => '',
            'error' => '',
            'redirect' => '',
            'nonce' => function_exists('wp_create_nonce') ? wp_create_nonce('wp_rest') : '',
            'registerOpen' => Auth::registrationOpen(),
        ], $overrides));
    }

    public static function accountNav(array $overrides = []): string
    {
        $user = Auth::currentUser();
        if ($user === null && ($overrides['fallback'] ?? true)) {
            return self::authForm(['mode' => 'login'] + $overrides);
        }

        $items = [];
        if (function_exists('wc_get_account_menu_items')) {
            $wishlistCount = Wishlist::count();
            $orders = Orders::stats();
            $accountUrl = Settings::pageUrls()['account'];
            foreach ((array) wc_get_account_menu_items() as $key => $label) {
                $items[] = [
                    'key' => (string) $key,
                    'label' => (string) $label,
                    'url' => function_exists('wc_get_account_endpoint_url') ? (string) wc_get_account_endpoint_url((string) $key) : $accountUrl,
                    'icon' => self::accountIcon((string) $key),
                    'count' => $key === 'orders' ? (int) $orders['orders'] : ($key === 'downloads' ? (int) $orders['downloads'] : 0),
                    'badge' => '',
                    'selected' => (string) ($overrides['active'] ?? 'dashboard') === (string) $key || (string) ($overrides['active'] ?? '') === (string) $label,
                ];
            }

            if (Settings::bool('enable_wishlist', true)) {
                $items[] = [
                    'key' => 'wishlist',
                    'label' => __('Wishlist', 'agency-commerce'),
                    'url' => function_exists('add_query_arg') ? add_query_arg('view', 'wishlist', $accountUrl) : $accountUrl,
                    'icon' => 'heart',
                    'count' => 0,
                    'badge' => (string) $wishlistCount,
                    'selected' => (string) ($overrides['active'] ?? 'dashboard') === 'wishlist',
                ];
            }
        }

        return self::component('account-nav', array_replace([
            'layout' => 'sidebar',
            'active' => 'dashboard',
            'showAvatar' => true,
            'showOrders' => true,
            'showDownloads' => true,
            'showAddresses' => true,
            'showPayment' => true,
            'showWishlist' => Settings::bool('enable_wishlist', true),
            'showLogout' => true,
            'title' => __('My account', 'agency-commerce'),
            'userName' => (string) ($user['name'] ?? ''),
            'userEmail' => (string) ($user['email'] ?? ''),
            'avatarUrl' => (string) ($user['avatar'] ?? ''),
            'items' => $items,
            'logoutUrl' => Auth::logoutUrl(),
            'logoutLabel' => __('Sign out', 'agency-commerce'),
            'ordersCount' => (int) ($user['orders_count'] ?? 0),
            'totalSpent' => (string) ($user['total_spent'] ?? ''),
        ], $overrides));
    }

    public static function wishlist(array $overrides = []): string
    {
        if (!Settings::bool('enable_wishlist', true)) {
            return '';
        }

        $summary = Wishlist::summary();
        $products = [];
        foreach ((array) $summary['items'] as $product) {
            $products[] = self::productCardArgs($product);
        }

        if ($products === []) {
            return self::component('product-grid', array_replace([
                'heading' => __('Your wishlist', 'agency-commerce'),
                'subheading' => __('Saved products', 'agency-commerce'),
                'products' => [],
                'emptyTitle' => __('Your wishlist is empty', 'agency-commerce'),
                'emptyText' => __('Save products you love and they will appear here.', 'agency-commerce'),
                'emptyActionLabel' => __('Browse the shop', 'agency-commerce'),
                'emptyActionUrl' => Settings::pageUrls()['shop'],
            ], $overrides));
        }

        return self::productGrid([], array_replace([
            'heading' => __('Your wishlist', 'agency-commerce'),
            'subheading' => sprintf(
                /* translators: %s: number of saved products. */
                _n('%s saved product', '%s saved products', (int) $summary['count'], 'agency-commerce'),
                number_format_i18n((int) $summary['count'])
            ),
            'products' => $products,
        ], $overrides));
    }

    public static function orders(array $overrides = []): string
    {
        if (!is_user_logged_in()) {
            return self::authForm(['mode' => 'login']);
        }

        $result = Orders::customerOrders((int) ($overrides['per_page'] ?? 10), (int) ($overrides['page'] ?? 1));

        return self::component('order-list', array_replace([
            'variant' => 'rows',
            'showStatus' => true,
            'showItems' => true,
            'showActions' => true,
            'title' => __('Your orders', 'agency-commerce'),
            'orders' => (array) $result['items'],
            'emptyTitle' => __('No orders yet', 'agency-commerce'),
            'emptyText' => __('When you place an order it will appear here.', 'agency-commerce'),
            'emptyActionLabel' => __('Start shopping', 'agency-commerce'),
            'emptyActionUrl' => Settings::pageUrls()['shop'],
            'pagination' => [
                'page' => (int) $result['page'],
                'pages' => (int) $result['pages'],
                'total' => (int) $result['total'],
            ],
        ], $overrides));
    }

    public static function related(int $productId, array $overrides = []): string
    {
        $products = ProductRepository::related($productId, (int) ($overrides['limit'] ?? 4));
        if ($products === []) {
            return '';
        }

        return self::productGrid([], array_replace([
            'heading' => __('You may also like', 'agency-commerce'),
            'subheading' => '',
            'products' => array_map([self::class, 'productCardArgs'], $products),
            'columns' => 4,
        ], $overrides));
    }

    public static function reviews(int $productId, array $overrides = []): string
    {
        if (!Settings::bool('enable_reviews', true)) {
            return '';
        }

        $product = ProductRepository::find($productId);
        if ($product === null) {
            return '';
        }

        $counts = (array) ($product['rating_counts'] ?? []);
        $total = max(1, (int) ($product['review_count'] ?? 0));
        $distribution = [];
        for ($stars = 5; $stars >= 1; $stars--) {
            $count = (int) ($counts[$stars] ?? 0);
            $distribution[] = [
                'stars' => $stars,
                'count' => $count,
                'percent' => (int) round(($count / $total) * 100),
            ];
        }

        $reviews = [];
        $comments = get_comments([
            'post_id' => $productId,
            'status' => 'approve',
            'number' => (int) ($overrides['limit'] ?? 10),
            'orderby' => 'comment_date_gmt',
            'order' => 'DESC',
        ]);
        foreach ((array) $comments as $comment) {
            if (!($comment instanceof \WP_Comment)) {
                continue;
            }
            $rating = (int) get_comment_meta((int) $comment->comment_ID, 'rating', true);
            $reviews[] = [
                'author' => (string) $comment->comment_author,
                'date' => (string) get_comment_date(get_option('date_format', 'F j, Y'), $comment),
                'rating' => $rating,
                'title' => (string) get_comment_meta((int) $comment->comment_ID, 'title', true),
                'body' => wp_kses_post((string) $comment->comment_content),
                'verified' => (bool) get_comment_meta((int) $comment->comment_ID, 'verified', true),
                'photos' => [],
                'helpful' => '',
            ];
        }

        $sortOptions = [
            ['value' => 'recent', 'label' => __('Most recent', 'agency-commerce'), 'selected' => true],
            ['value' => 'highest', 'label' => __('Highest rating', 'agency-commerce'), 'selected' => false],
            ['value' => 'lowest', 'label' => __('Lowest rating', 'agency-commerce'), 'selected' => false],
        ];

        return self::component('reviews-summary', array_replace([
            'showDistribution' => true,
            'showPhotos' => false,
            'showVerified' => true,
            'showForm' => true,
            'showSort' => true,
            'average' => (string) number_format_i18n((float) ($product['rating'] ?? 0), 1),
            'count' => sprintf(
                /* translators: %s: review count. */
                _n('%s review', '%s reviews', (int) ($product['review_count'] ?? 0), 'agency-commerce'),
                number_format_i18n((int) ($product['review_count'] ?? 0))
            ),
            'distribution' => $distribution,
            'reviews' => $reviews,
            'writeLabel' => __('Write a review', 'agency-commerce'),
            'writeUrl' => (string) ($product['url'] ?? '') . '#review_form',
            'sortLabel' => __('Sort reviews', 'agency-commerce'),
            'sortOptions' => $sortOptions,
            'emptyLabel' => __('No reviews yet. Be the first to share your experience.', 'agency-commerce'),
            'loadMoreLabel' => __('Load more reviews', 'agency-commerce'),
            'loadMoreUrl' => '',
        ], $overrides));
    }

    public static function categoryNav(array $overrides = []): string
    {
        $tree = ProductRepository::categoryTree((int) ($overrides['depth'] ?? 2));
        $items = [];
        foreach ($tree as $category) {
            $items[] = self::categoryItem($category);
        }

        return self::component('category-nav', array_replace([
            'layout' => 'bar',
            'showIcons' => false,
            'showCounts' => true,
            'showImages' => false,
            'sticky' => false,
            'title' => __('Shop by category', 'agency-commerce'),
            'items' => $items,
            'moreLabel' => __('All categories', 'agency-commerce'),
            'moreUrl' => Settings::pageUrls()['shop'],
        ], $overrides));
    }

    /**
     * @param array<string, mixed> $category
     * @return array<string, mixed>
     */
    private static function categoryItem(array $category): array
    {
        $children = [];
        foreach ((array) ($category['children'] ?? []) as $child) {
            if (is_array($child)) {
                $children[] = self::categoryItem($child);
            }
        }

        return [
            'label' => (string) ($category['name'] ?? ''),
            'url' => (string) ($category['url'] ?? ''),
            'count' => (int) ($category['count'] ?? 0),
            'icon' => '',
            'image' => is_array($category['image'] ?? null) ? (string) $category['image']['src'] : '',
            'description' => (string) ($category['description'] ?? ''),
            'children' => $children,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private static function footerColumns(): array
    {
        $location = Settings::string('footer_menu_location', 'footer');
        $items = self::menuItems($location);

        if ($items === []) {
            return [
                [
                    'title' => __('Shop', 'agency-commerce'),
                    'links' => [
                        ['label' => __('New arrivals', 'agency-commerce'), 'url' => Settings::pageUrls()['shop']],
                        ['label' => __('All products', 'agency-commerce'), 'url' => Settings::pageUrls()['shop']],
                    ],
                ],
                [
                    'title' => __('Help', 'agency-commerce'),
                    'links' => [
                        ['label' => __('Contact', 'agency-commerce'), 'url' => Settings::pageUrls()['home']],
                        ['label' => __('Shipping', 'agency-commerce'), 'url' => Settings::pageUrls()['home']],
                        ['label' => __('Returns', 'agency-commerce'), 'url' => Settings::pageUrls()['home']],
                    ],
                ],
            ];
        }

        $columns = [];
        foreach ($items as $item) {
            if ((int) $item->menu_item_parent !== 0) {
                continue;
            }
            $links = [];
            foreach ($items as $child) {
                if ((int) $child->menu_item_parent === (int) $item->ID) {
                    $links[] = ['label' => (string) $child->title, 'url' => (string) $child->url];
                }
            }
            $columns[] = [
                'title' => (string) $item->title,
                'links' => $links !== [] ? $links : [['label' => (string) $item->title, 'url' => (string) $item->url]],
            ];
        }

        return $columns;
    }

    /**
     * @param array<int, array<string, string>> $fallback
     * @return array<int, array<string, string>>
     */
    private static function menuLinks(string $location, array $fallback): array
    {
        $items = self::menuItems($location);
        if ($items === []) {
            return $fallback;
        }

        $links = [];
        foreach ($items as $item) {
            $links[] = ['label' => (string) $item->title, 'url' => (string) $item->url];
        }

        return $links;
    }

    /**
     * @return array<int, \WP_Post>
     */
    private static function menuItems(string $location): array
    {
        if ($location === '' || !function_exists('get_nav_menu_locations')) {
            return [];
        }

        $locations = get_nav_menu_locations();
        $menuId = isset($locations[$location]) ? (int) $locations[$location] : 0;
        if ($menuId <= 0) {
            return [];
        }

        $items = wp_get_nav_menu_items($menuId);

        return is_array($items) ? $items : [];
    }

    private static function accountIcon(string $key): string
    {
        return match ($key) {
            'orders' => 'package',
            'downloads' => 'download',
            'edit-address', 'addresses' => 'map-pin',
            'payment-methods' => 'credit-card',
            'edit-account' => 'user',
            'customer-logout' => 'logout',
            'wishlist' => 'heart',
            default => 'home',
        };
    }

    private static function component(string $name, array $args = []): string
    {
        if (!function_exists('agency_component')) {
            return '';
        }

        return agency_component($name, $args);
    }
}
