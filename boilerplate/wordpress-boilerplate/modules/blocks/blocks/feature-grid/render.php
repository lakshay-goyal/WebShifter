<?php
declare(strict_types=1);
/**
 * Server render for agency/feature-grid.
 *
 * @var array<string, mixed> $attributes
 */

if (!defined('ABSPATH')) {
    exit;
}

$attributes = isset($attributes) && is_array($attributes) ? $attributes : [];

$heading = isset($attributes['heading']) ? (string) $attributes['heading'] : '';
$intro = isset($attributes['intro']) ? (string) $attributes['intro'] : '';
$items = isset($attributes['items']) && is_array($attributes['items']) ? $attributes['items'] : [];

$cleanItems = [];
foreach ($items as $item) {
    if (!is_array($item)) {
        continue;
    }

    $title = isset($item['title']) ? (string) $item['title'] : '';
    $body = isset($item['body']) ? (string) $item['body'] : '';
    $icon = isset($item['icon']) ? (string) $item['icon'] : '';

    if ($title === '' && $body === '' && $icon === '') {
        continue;
    }

    $cleanItems[] = [
        'title' => $title,
        'body' => $body,
        'icon' => $icon,
    ];
}
?>
<section <?php echo get_block_wrapper_attributes(['class' => 'agency-feature-grid']); ?>>
    <div class="agency-feature-grid__inner">
        <?php if ($heading !== '') : ?>
            <h2 class="agency-feature-grid__heading"><?php echo wp_kses_post($heading); ?></h2>
        <?php endif; ?>

        <?php if ($intro !== '') : ?>
            <div class="agency-feature-grid__intro"><?php echo wp_kses_post($intro); ?></div>
        <?php endif; ?>

        <?php if ($cleanItems !== []) : ?>
            <ul class="agency-feature-grid__items">
                <?php foreach ($cleanItems as $item) : ?>
                    <li class="agency-feature-grid__item">
                        <?php if ($item['icon'] !== '') : ?>
                            <span class="agency-feature-grid__icon" aria-hidden="true"><?php echo esc_html($item['icon']); ?></span>
                        <?php endif; ?>

                        <?php if ($item['title'] !== '') : ?>
                            <h3 class="agency-feature-grid__title"><?php echo esc_html($item['title']); ?></h3>
                        <?php endif; ?>

                        <?php if ($item['body'] !== '') : ?>
                            <p class="agency-feature-grid__body"><?php echo nl2br(esc_html($item['body'])); ?></p>
                        <?php endif; ?>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
    </div>
</section>
