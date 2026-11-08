<?php
declare(strict_types=1);
/**
 * Server render for agency/cta.
 *
 * @var array<string, mixed> $attributes
 */

if (!defined('ABSPATH')) {
    exit;
}

$attributes = isset($attributes) && is_array($attributes) ? $attributes : [];

$heading = isset($attributes['heading']) ? (string) $attributes['heading'] : '';
$body = isset($attributes['body']) ? (string) $attributes['body'] : '';
$buttonLabel = isset($attributes['buttonLabel']) ? (string) $attributes['buttonLabel'] : '';
$buttonUrl = isset($attributes['buttonUrl']) ? (string) $attributes['buttonUrl'] : '';

$hasButton = $buttonLabel !== '' && $buttonUrl !== '';
?>
<section <?php echo get_block_wrapper_attributes(['class' => 'agency-cta']); ?>>
    <div class="agency-cta__inner">
        <?php if ($heading !== '') : ?>
            <h2 class="agency-cta__heading"><?php echo wp_kses_post($heading); ?></h2>
        <?php endif; ?>

        <?php if ($body !== '') : ?>
            <div class="agency-cta__body"><?php echo wp_kses_post($body); ?></div>
        <?php endif; ?>

        <?php if ($hasButton) : ?>
            <p class="agency-cta__actions">
                <a class="agency-button agency-button--primary" href="<?php echo esc_url($buttonUrl); ?>">
                    <?php echo esc_html($buttonLabel); ?>
                </a>
            </p>
        <?php endif; ?>
    </div>
</section>
