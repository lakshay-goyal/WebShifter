<?php
/**
 * Order list render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'rows');
$showStatus = (bool) ($args['showStatus'] ?? true);
$showItems = (bool) ($args['showItems'] ?? true);
$showActions = (bool) ($args['showActions'] ?? true);

$title = $text('title');
$orders = is_array($args['orders'] ?? null) ? $args['orders'] : [];
$emptyTitle = $text('emptyTitle');
$emptyText = $text('emptyText');
$emptyActionLabel = $text('emptyActionLabel');
$emptyActionUrl = trim((string) ($args['emptyActionUrl'] ?? ''));
$pagination = is_array($args['pagination'] ?? null) ? $args['pagination'] : [];
?>
<section <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($title !== '') : ?>
        <header class="agency-ui-order-list__header">
            <h2 class="agency-ui-order-list__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
        </header>
    <?php endif; ?>

    <?php if ($orders === []) : ?>
        <?php
        echo $component('empty-state', [
            'variant' => 'panel',
            'iconName' => 'package',
            'title' => wp_strip_all_tags((string) ($args['emptyTitle'] ?? '')),
            'description' => wp_strip_all_tags((string) ($args['emptyText'] ?? '')),
            'actionLabel' => (string) ($args['emptyActionLabel'] ?? ''),
            'actionUrl' => $emptyActionUrl,
            'secondaryLabel' => '',
        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the empty-state component.
        ?>
    <?php else : ?>
        <ol class="agency-ui-order-list__orders">
            <?php foreach ($orders as $order) : ?>
                <?php
                if (!is_array($order)) {
                    continue;
                }
                $number = (string) ($order['number'] ?? '');
                $status = (string) ($order['status'] ?? '');
                $statusLabel = (string) ($order['status_label'] ?? $status);
                $date = (string) ($order['date_label'] ?? ($order['date'] ?? ''));
                $total = (string) ($order['total'] ?? '');
                $itemCount = (int) ($order['item_count'] ?? 0);
                $items = is_array($order['items'] ?? null) ? $order['items'] : [];
                $urls = is_array($order['urls'] ?? null) ? $order['urls'] : [];
                $tone = match ($status) {
                    'completed' => 'success',
                    'processing', 'on-hold' => 'info',
                    'pending', 'failed' => 'warning',
                    'cancelled', 'refunded' => 'danger',
                    default => 'neutral',
                };
                ?>
                <li class="agency-ui-order-list__order">
                    <div class="agency-ui-order-list__order-head">
                        <div class="agency-ui-order-list__order-id">
                            <span class="agency-ui-order-list__number"><?php echo esc_html(sprintf(__('Order #%s', 'agency-components'), $number)); ?></span>
                            <span class="agency-ui-order-list__date"><?php echo esc_html($date); ?></span>
                        </div>

                        <div class="agency-ui-order-list__order-meta">
                            <?php if ($showStatus && $statusLabel !== '') : ?>
                                <?php
                                echo $component('badge', [
                                    'label' => $statusLabel,
                                    'tone' => $tone,
                                    'variant' => 'soft',
                                    'size' => 'sm',
                                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the badge component.
                                ?>
                            <?php endif; ?>
                            <span class="agency-ui-order-list__total"><?php echo esc_html($total); ?></span>
                        </div>
                    </div>

                    <?php if ($showItems && $items !== []) : ?>
                        <ul class="agency-ui-order-list__items">
                            <?php foreach ($items as $item) : ?>
                                <?php
                                if (!is_array($item)) {
                                    continue;
                                }
                                $itemName = (string) ($item['name'] ?? '');
                                $itemQuantity = (int) ($item['quantity'] ?? 0);
                                $itemTotal = (string) ($item['total'] ?? '');
                                $itemImage = is_array($item['image'] ?? null) ? $item['image'] : null;
                                if ($itemName === '') {
                                    continue;
                                }
                                ?>
                                <li class="agency-ui-order-list__item">
                                    <?php if ($itemImage !== null && (string) ($itemImage['src'] ?? '') !== '') : ?>
                                        <img class="agency-ui-order-list__thumb" src="<?php echo esc_url((string) $itemImage['src']); ?>" alt="<?php echo esc_attr((string) ($itemImage['alt'] ?? '')); ?>" loading="lazy" decoding="async">
                                    <?php else : ?>
                                        <span class="agency-ui-order-list__thumb agency-ui-order-list__thumb--placeholder" aria-hidden="true"><?php echo $icon('package'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                                    <?php endif; ?>
                                    <span class="agency-ui-order-list__item-name"><?php echo esc_html($itemName); ?></span>
                                    <span class="agency-ui-order-list__item-qty"><?php echo esc_html(sprintf(__('× %d', 'agency-components'), $itemQuantity)); ?></span>
                                    <span class="agency-ui-order-list__item-total"><?php echo esc_html($itemTotal); ?></span>
                                </li>
                            <?php endforeach; ?>
                        </ul>
                    <?php elseif ($itemCount > 0) : ?>
                        <p class="agency-ui-order-list__item-count"><?php echo esc_html(sprintf(_n('%d item', '%d items', $itemCount, 'agency-components'), $itemCount)); ?></p>
                    <?php endif; ?>

                    <?php if ($showActions && $urls !== []) : ?>
                        <div class="agency-ui-order-list__actions">
                            <?php if ((string) ($urls['view'] ?? '') !== '') : ?>
                                <a class="agency-ui-order-list__action" href="<?php echo esc_url((string) $urls['view']); ?>"><?php echo esc_html__('View order', 'agency-components'); ?></a>
                            <?php endif; ?>
                            <?php if ((string) ($urls['pay'] ?? '') !== '') : ?>
                                <a class="agency-ui-order-list__action agency-ui-order-list__action--primary" href="<?php echo esc_url((string) $urls['pay']); ?>"><?php echo esc_html__('Pay now', 'agency-components'); ?></a>
                            <?php endif; ?>
                            <?php if ((string) ($urls['reorder'] ?? '') !== '') : ?>
                                <a class="agency-ui-order-list__action" href="<?php echo esc_url((string) $urls['reorder']); ?>"><?php echo esc_html__('Order again', 'agency-components'); ?></a>
                            <?php endif; ?>
                            <?php if ((string) ($urls['cancel'] ?? '') !== '') : ?>
                                <a class="agency-ui-order-list__action agency-ui-order-list__action--danger" href="<?php echo esc_url((string) $urls['cancel']); ?>"><?php echo esc_html__('Cancel', 'agency-components'); ?></a>
                            <?php endif; ?>
                        </div>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ol>

        <?php
        $page = max(1, (int) ($pagination['page'] ?? 1));
        $pages = max(0, (int) ($pagination['pages'] ?? 1));
        if ($pages > 1) :
            ?>
            <nav class="agency-ui-order-list__pagination" aria-label="<?php echo esc_attr__('Order pages', 'agency-components'); ?>">
                <?php if ($page > 1) : ?>
                    <a href="<?php echo esc_url(add_query_arg('paged', $page - 1)); ?>"><?php echo esc_html__('Previous', 'agency-components'); ?></a>
                <?php endif; ?>
                <span><?php echo esc_html(sprintf(__('Page %1$d of %2$d', 'agency-components'), $page, $pages)); ?></span>
                <?php if ($page < $pages) : ?>
                    <a href="<?php echo esc_url(add_query_arg('paged', $page + 1)); ?>"><?php echo esc_html__('Next', 'agency-components'); ?></a>
                <?php endif; ?>
            </nav>
        <?php endif; ?>
    <?php endif; ?>
</section>
