<?php
/**
 * Product grid render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'grid');
$columns = max(2, min(6, (int) ($args['columns'] ?? 4)));
$gap = (string) ($args['gap'] ?? 'md');
$showHeading = (bool) ($args['showHeading'] ?? true);
$showSubheading = (bool) ($args['showSubheading'] ?? true);
$showAction = (bool) ($args['showAction'] ?? false);
$showResultCount = (bool) ($args['showResultCount'] ?? true);

$heading = $text('heading');
$subheading = $text('subheading');
$actionLabel = $text('actionLabel');
$actionUrl = trim((string) ($args['actionUrl'] ?? ''));
$products = is_array($args['products'] ?? null) ? $args['products'] : [];
$emptyTitle = $text('emptyTitle');
$emptyText = $text('emptyText');
$emptyActionLabel = $text('emptyActionLabel');
$emptyActionUrl = trim((string) ($args['emptyActionUrl'] ?? ''));
$footerNote = $text('footerNote');

$hasHeader = ($showHeading && $heading !== '') || ($showSubheading && $subheading !== '') || ($showAction && $actionLabel !== '' && $actionUrl !== '');
?>
<section <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($hasHeader) : ?>
        <header class="agency-ui-product-grid__header">
            <div class="agency-ui-product-grid__heading-group">
                <?php if ($showHeading && $heading !== '') : ?>
                    <h2 class="agency-ui-product-grid__heading"><?php echo $heading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
                <?php endif; ?>

                <?php if ($showSubheading && $subheading !== '') : ?>
                    <?php if ($showResultCount) : ?>
                        <span class="agency-ui-product-grid__count"><?php echo $subheading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                    <?php else : ?>
                        <p class="agency-ui-product-grid__subheading"><?php echo $subheading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                    <?php endif; ?>
                <?php endif; ?>
            </div>

            <?php if ($showAction && $actionLabel !== '' && $actionUrl !== '') : ?>
                <a class="agency-ui-product-grid__action" href="<?php echo esc_url($actionUrl); ?>">
                    <?php echo $actionLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                </a>
            <?php endif; ?>
        </header>
    <?php endif; ?>

    <?php if ($args['loading']) : ?>
        <div class="agency-ui-product-grid__loading" aria-busy="true">
            <span class="agency-ui-visually-hidden" role="status"><?php echo $text('loadingLabel'); ?></span>
            <ul class="agency-ui-product-grid__items" data-variant="<?php echo esc_attr($variant); ?>" data-columns="<?php echo esc_attr((string) $columns); ?>" data-gap="<?php echo esc_attr($gap); ?>">
            <?php for ($index = 0; $index < $args['loadingCount']; $index++) : ?>
                <li aria-hidden="true"><?php echo $component('skeleton', ['variant' => 'product', 'busy' => false]); ?></li>
            <?php endfor; ?>
            </ul>
        </div>
    <?php elseif ($has('errorMessage')) : ?>
        <div class="agency-ui-product-grid__error"><?php echo $component('alert', ['tone' => 'danger', 'message' => $args['errorMessage'], 'title' => '', 'dismissible' => false]); ?></div>
    <?php elseif ($products === []) : ?>
        <div class="agency-ui-product-grid__empty">
            <?php
            echo $component('empty-state', [
                'variant' => 'panel',
                'iconName' => 'search',
                'title' => $emptyTitle !== '' ? wp_strip_all_tags((string) ($args['emptyTitle'] ?? '')) : __('No products found', 'agency-components'),
                'description' => wp_strip_all_tags((string) ($args['emptyText'] ?? '')),
                'actionLabel' => (string) ($args['emptyActionLabel'] ?? ''),
                'actionUrl' => $emptyActionUrl,
                'secondaryLabel' => '',
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the empty-state component.
            ?>
        </div>
    <?php else : ?>
        <ul class="agency-ui-product-grid__items" data-variant="<?php echo esc_attr($variant); ?>" data-columns="<?php echo esc_attr((string) $columns); ?>" data-gap="<?php echo esc_attr($gap); ?>">
            <?php foreach ($products as $product) : ?>
                <?php
                if (!is_array($product)) {
                    continue;
                }
                $cardArgs = $product;
                if ($variant === 'list') {
                    $cardArgs['variant'] = 'horizontal';
                }
                ?>
                <li class="agency-ui-product-grid__item">
                    <?php echo $component('product-card', $cardArgs); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the product-card component. ?>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php endif; ?>

    <?php if ($footerNote !== '') : ?>
        <p class="agency-ui-product-grid__footer"><?php echo $footerNote; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</section>
