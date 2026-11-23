<?php
/**
 * Account navigation render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$layout = (string) ($args['layout'] ?? 'sidebar');
$active = (string) ($args['active'] ?? 'dashboard');
$showAvatar = (bool) ($args['showAvatar'] ?? true);
$showOrders = (bool) ($args['showOrders'] ?? true);
$showDownloads = (bool) ($args['showDownloads'] ?? true);
$showAddresses = (bool) ($args['showAddresses'] ?? true);
$showPayment = (bool) ($args['showPayment'] ?? true);
$showWishlist = (bool) ($args['showWishlist'] ?? true);
$showLogout = (bool) ($args['showLogout'] ?? true);

$title = $text('title');
$userName = $text('userName');
$userEmail = $text('userEmail');
$avatarUrl = trim((string) ($args['avatarUrl'] ?? ''));
$items = is_array($args['items'] ?? null) ? $args['items'] : [];
$logoutUrl = trim((string) ($args['logoutUrl'] ?? ''));
$logoutLabel = $text('logoutLabel');
$ordersCount = max(0, (int) ($args['ordersCount'] ?? 0));
$totalSpent = $text('totalSpent');

$isVisible = static function (string $key) use ($showOrders, $showDownloads, $showAddresses, $showPayment, $showWishlist, $showLogout): bool {
    return match ($key) {
        'orders' => $showOrders,
        'downloads' => $showDownloads,
        'edit-address', 'addresses' => $showAddresses,
        'payment-methods' => $showPayment,
        'wishlist' => $showWishlist,
        'customer-logout' => false,
        default => true,
    };
};
?>
<nav <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?> aria-label="<?php echo esc_attr(wp_strip_all_tags((string) ($args['title'] ?? ''))); ?>">
    <header class="agency-ui-account-nav__header">
        <?php if ($showAvatar && $avatarUrl !== '') : ?>
            <img class="agency-ui-account-nav__avatar" src="<?php echo esc_url($avatarUrl); ?>" alt="" width="48" height="48" loading="lazy" decoding="async">
        <?php endif; ?>

        <div class="agency-ui-account-nav__identity">
            <?php if ($title !== '') : ?>
                <span class="agency-ui-account-nav__eyebrow"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
            <span class="agency-ui-account-nav__name"><?php echo $userName; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php if ($userEmail !== '') : ?>
                <span class="agency-ui-account-nav__email"><?php echo $userEmail; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
        </div>
    </header>

    <dl class="agency-ui-account-nav__stats">
        <div>
            <dt><?php echo esc_html__('Orders', 'agency-components'); ?></dt>
            <dd><?php echo esc_html(number_format_i18n($ordersCount)); ?></dd>
        </div>
        <div>
            <dt><?php echo esc_html__('Total spent', 'agency-components'); ?></dt>
            <dd><?php echo $totalSpent; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
        </div>
    </dl>

    <ul class="agency-ui-account-nav__items">
        <?php foreach ($items as $item) : ?>
            <?php
            if (!is_array($item)) {
                continue;
            }
            $key = (string) ($item['key'] ?? '');
            $label = (string) ($item['label'] ?? '');
            $url = (string) ($item['url'] ?? '');
            $iconName = (string) ($item['icon'] ?? '');
            $count = isset($item['count']) && is_numeric($item['count']) ? (int) $item['count'] : 0;
            $badge = (string) ($item['badge'] ?? '');
            if ($key === '' || $label === '' || !$isVisible($key)) {
                continue;
            }
            $isActive = $active === $key || $active === $label || !empty($item['selected']);
            ?>
            <li class="agency-ui-account-nav__item">
                <a class="agency-ui-account-nav__link" href="<?php echo esc_url($url); ?>" <?php echo $isActive ? 'aria-current="page"' : ''; ?>>
                    <?php if ($iconName !== '') : ?>
                        <span class="agency-ui-account-nav__icon" aria-hidden="true"><?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <?php endif; ?>
                    <span class="agency-ui-account-nav__label"><?php echo esc_html($label); ?></span>
                    <?php if ($badge !== '') : ?>
                        <span class="agency-ui-account-nav__badge"><?php echo esc_html($badge); ?></span>
                    <?php elseif ($count > 0) : ?>
                        <span class="agency-ui-account-nav__count"><?php echo esc_html(number_format_i18n($count)); ?></span>
                    <?php endif; ?>
                </a>
            </li>
        <?php endforeach; ?>
    </ul>

    <?php if ($showLogout && $logoutUrl !== '' && $logoutLabel !== '') : ?>
        <a class="agency-ui-account-nav__logout" href="<?php echo esc_url($logoutUrl); ?>">
            <?php echo $icon('logout'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            <span><?php echo $logoutLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </a>
    <?php endif; ?>
</nav>
