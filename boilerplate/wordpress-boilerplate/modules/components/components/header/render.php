<?php
/**
 * Site header render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $attr
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'marketplace');
$sticky = (bool) ($args['sticky'] ?? false);
$dismissible = (bool) ($args['dismissible'] ?? false);
$navColumns = (bool) ($args['navColumns'] ?? false);
$mobileMenu = (bool) ($args['mobileMenu'] ?? true);
$menuOpen = (bool) ($args['menuOpen'] ?? false);
$cartCount = max(0, (int) ($args['cartCount'] ?? 0));
$cartCountCap = max(0, (int) ($args['cartCountCap'] ?? 99));
$wishlistCount = max(0, (int) ($args['wishlistCount'] ?? 0));

$searchIcon = (string) ($args['searchIcon'] ?? 'search');
$accountIcon = (string) ($args['accountIcon'] ?? 'user');
$wishlistIcon = (string) ($args['wishlistIcon'] ?? 'heart');
$cartIcon = (string) ($args['cartIcon'] ?? 'cart');
$menuIcon = (string) ($args['menuIcon'] ?? 'menu');
$closeIcon = (string) ($args['closeIcon'] ?? 'close');

$resolveArray = static function (string $name) use ($args, $manifest): array {
    $raw = $args[$name] ?? null;
    if (is_string($raw)) {
        $decoded = json_decode($raw, true);
        $raw = is_array($decoded) ? $decoded : null;
    }
    if (is_array($raw)) {
        return array_values($raw);
    }
    foreach ((array) ($manifest['slots'] ?? []) as $entry) {
        if (is_array($entry) && (string) ($entry['name'] ?? '') === $name) {
            $default = $entry['default'] ?? [];

            return is_array($default) ? array_values($default) : [];
        }
    }

    return [];
};

$brand = $text('brand');
$brandUrl = $text('brandUrl');
$navigation = $resolveArray('navigation');
$navLabel = $text('navLabel');
$searchLabel = $text('searchLabel');
$searchLabelPlain = trim(wp_strip_all_tags(html_entity_decode($searchLabel, ENT_QUOTES, 'UTF-8')));
$mobileMenuLabel = $text('mobileMenuLabel');
$closeMenuLabel = $text('closeMenuLabel');
$accountLabel = $text('accountLabel');
$accountUrl = $text('accountUrl');
$wishlistLabelPlain = trim(wp_strip_all_tags(html_entity_decode($text('wishlistLabel'), ENT_QUOTES, 'UTF-8')));
$wishlistSentence = $wishlistCount > 0
    ? sprintf('%s, %d saved', $wishlistLabelPlain, $wishlistCount)
    : $wishlistLabelPlain;
$wishlistUrl = $text('wishlistUrl');
$cartLabel = $text('cartLabel');
$cartLabelPlain = trim(wp_strip_all_tags(html_entity_decode($cartLabel, ENT_QUOTES, 'UTF-8')));
$cartUrl = $text('cartUrl');
$announcement = $text('announcement');
$announcementPlain = trim(wp_strip_all_tags(html_entity_decode($announcement, ENT_QUOTES, 'UTF-8')));
$announcementLabel = $text('announcementLabel');
$announcementLinkLabel = $text('announcementLinkLabel');
$announcementUrl = $text('announcementUrl');
$announcementDismissLabel = $text('announcementDismissLabel');

$showNav = $variant !== 'minimal' && $navigation !== [];
$showBarSearch = in_array($variant, ['marketplace', 'promo'], true) && $searchLabelPlain !== '';
$showMinimalSearch = $variant === 'minimal' && $searchLabelPlain !== '';
$showAccount = $variant === 'marketplace';
$showWishlist = $variant === 'marketplace';
$showCartText = in_array($variant, ['boutique', 'promo'], true);
$showAnnouncement = $variant === 'promo' && $announcementPlain !== '';

$cartSentence = $cartCount === 0
    ? sprintf('%s, empty', $cartLabelPlain)
    : sprintf($cartCount === 1 ? '%s, %d item' : '%s, %d items', $cartLabelPlain, $cartCount);
$cartBubble = '';
if ($cartCount > 0) {
    $cartBubble = ($cartCountCap > 0 && $cartCount > $cartCountCap)
        ? $cartCountCap . '+'
        : (string) $cartCount;
}

$GLOBALS['agency_ui_header_seq'] = (int) ($GLOBALS['agency_ui_header_seq'] ?? 0) + 1;
$navId = 'agency-ui-header-nav-' . (int) $GLOBALS['agency_ui_header_seq'];
?>
<header <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by Support::attributes(). ?> role="banner">
    <?php if ($showAnnouncement) : ?>
        <div class="agency-ui-header__announcement" role="region" aria-label="<?php echo $announcementLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
            <p class="agency-ui-header__announcement-message">
                <?php echo $announcement; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                <?php if ($announcementUrl !== '' && $announcementLinkLabel !== '') : ?>
                    <a href="<?php echo $announcementUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>"><?php echo $announcementLinkLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
                <?php endif; ?>
            </p>
            <?php if ($dismissible) : ?>
                <button class="agency-ui-header__icon agency-ui-header__announcement-dismiss" type="button" aria-label="<?php echo $announcementDismissLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
                    <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </button>
            <?php endif; ?>
        </div>
    <?php endif; ?>

    <div class="agency-ui-header__bar">
        <a class="agency-ui-header__brand" href="<?php echo $brandUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>"><?php echo $brand; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>

        <?php if ($showBarSearch) : ?>
            <button class="agency-ui-header__search" type="button">
                <span class="agency-ui-header__icon-mark" aria-hidden="true"><?php echo $icon($searchIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <span class="agency-ui-header__search-label"><?php echo $searchLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            </button>
        <?php endif; ?>

        <?php if ($showNav) : ?>
            <nav class="agency-ui-header__nav" id="<?php echo esc_attr($navId); ?>" aria-label="<?php echo $navLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
                <ul class="agency-ui-header__nav-list"<?php echo $navColumns ? ' data-columns="true"' : ''; ?>>
                    <?php foreach ($navigation as $item) : ?>
                        <?php
                        if (!is_array($item)) {
                            $item = ['label' => (string) $item];
                        }
                        $itemLabel = trim((string) ($item['label'] ?? ''));
                        if ($itemLabel === '') {
                            continue;
                        }
                        $itemUrl = (string) ($item['url'] ?? '');
                        $itemCurrent = (bool) ($item['current'] ?? false);
                        $children = isset($item['children']) && is_array($item['children']) ? $item['children'] : [];
                        ?>
                        <?php if ($navColumns && $children !== []) : ?>
                            <li class="agency-ui-header__nav-column">
                                <p class="agency-ui-header__nav-group"><?php echo esc_html($itemLabel); ?></p>
                                <ul class="agency-ui-header__nav-sublist">
                                    <?php foreach ($children as $child) : ?>
                                        <?php
                                        if (!is_array($child)) {
                                            $child = ['label' => (string) $child];
                                        }
                                        $childLabel = trim((string) ($child['label'] ?? ''));
                                        if ($childLabel === '') {
                                            continue;
                                        }
                                        ?>
                                        <li>
                                            <a class="agency-ui-header__nav-link" href="<?php echo esc_url((string) ($child['url'] ?? '#')); ?>"<?php echo !empty($child['current']) ? ' aria-current="page"' : ''; ?>><?php echo esc_html($childLabel); ?></a>
                                        </li>
                                    <?php endforeach; ?>
                                </ul>
                            </li>
                        <?php else : ?>
                            <li>
                                <?php if ($itemUrl !== '') : ?>
                                    <a class="agency-ui-header__nav-link" href="<?php echo esc_url($itemUrl); ?>"<?php echo $itemCurrent ? ' aria-current="page"' : ''; ?>><?php echo esc_html($itemLabel); ?></a>
                                <?php else : ?>
                                    <span class="agency-ui-header__nav-link"<?php echo $itemCurrent ? ' aria-current="page"' : ''; ?>><?php echo esc_html($itemLabel); ?></span>
                                <?php endif; ?>
                            </li>
                        <?php endif; ?>
                    <?php endforeach; ?>
                </ul>
            </nav>
        <?php endif; ?>

        <div class="agency-ui-header__actions">
            <?php if ($showMinimalSearch) : ?>
                <button class="agency-ui-header__icon agency-ui-header__search-action" type="button" aria-label="<?php echo $searchLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
                    <?php echo $icon($searchIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </button>
            <?php endif; ?>

            <?php if ($showAccount) : ?>
                <a class="agency-ui-header__icon" href="<?php echo $accountUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>" aria-label="<?php echo $accountLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
                    <?php echo $icon($accountIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </a>
            <?php endif; ?>

            <?php if ($showWishlist) : ?>
                <a class="agency-ui-header__icon" href="<?php echo $wishlistUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>" aria-label="<?php echo esc_attr($wishlistSentence); ?>">
                    <?php echo $icon($wishlistIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                    <?php if ($wishlistCount > 0) : ?>
                        <span class="agency-ui-header__count" aria-hidden="true"><?php echo esc_html((string) $wishlistCount); ?></span>
                    <?php endif; ?>
                </a>
            <?php endif; ?>

            <a class="agency-ui-header__cart" href="<?php echo $cartUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>" aria-label="<?php echo esc_attr($cartSentence); ?>">
                <?php echo $icon($cartIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                <?php if ($showCartText) : ?>
                    <span class="agency-ui-header__cart-label"><?php echo $cartLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php endif; ?>
                <?php if ($cartBubble !== '') : ?>
                    <span class="agency-ui-header__count" aria-hidden="true"><?php echo esc_html($cartBubble); ?></span>
                <?php endif; ?>
            </a>
            <span class="agency-ui-header__cart-live" aria-live="polite"><?php echo esc_html($cartSentence); ?></span>

            <?php if ($showNav && $mobileMenu) : ?>
                <button class="agency-ui-header__icon agency-ui-header__menu" type="button" aria-expanded="<?php echo $menuOpen ? 'true' : 'false'; ?>" aria-controls="<?php echo esc_attr($navId); ?>">
                    <?php echo $icon($menuOpen ? $closeIcon : $menuIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                    <span class="agency-ui-header__menu-label"><?php echo $menuOpen ? $closeMenuLabel : $mobileMenuLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                </button>
            <?php endif; ?>
        </div>
    </div>
</header>
