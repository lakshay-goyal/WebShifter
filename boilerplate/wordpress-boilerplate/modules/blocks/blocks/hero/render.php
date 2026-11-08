<?php
declare(strict_types=1);
/**
 * Server render for agency/hero.
 *
 * @var array<string, mixed> $attributes
 */

if (!defined('ABSPATH')) {
    exit;
}

$attributes = isset($attributes) && is_array($attributes) ? $attributes : [];

$eyebrow = isset($attributes['eyebrow']) ? (string) $attributes['eyebrow'] : '';
$heading = isset($attributes['heading']) ? (string) $attributes['heading'] : '';
$body = isset($attributes['body']) ? (string) $attributes['body'] : '';
$primaryLabel = isset($attributes['primaryLabel']) ? (string) $attributes['primaryLabel'] : '';
$primaryUrl = isset($attributes['primaryUrl']) ? (string) $attributes['primaryUrl'] : '';
$secondaryLabel = isset($attributes['secondaryLabel']) ? (string) $attributes['secondaryLabel'] : '';
$secondaryUrl = isset($attributes['secondaryUrl']) ? (string) $attributes['secondaryUrl'] : '';

$variant = isset($attributes['variant']) ? (string) $attributes['variant'] : 'default';
if (!in_array($variant, ['default', 'primary'], true)) {
    $variant = 'default';
}

$hasPrimary = $primaryLabel !== '' && $primaryUrl !== '';
$hasSecondary = $secondaryLabel !== '' && $secondaryUrl !== '';
?>
<section <?php echo get_block_wrapper_attributes(['class' => 'agency-hero agency-hero--' . $variant]); ?>>
    <div class="agency-hero__inner">
        <?php if ($eyebrow !== '') : ?>
            <p class="agency-hero__eyebrow"><?php echo esc_html($eyebrow); ?></p>
        <?php endif; ?>

        <?php if ($heading !== '') : ?>
            <h2 class="agency-hero__heading"><?php echo wp_kses_post($heading); ?></h2>
        <?php endif; ?>

        <?php if ($body !== '') : ?>
            <div class="agency-hero__body"><?php echo wp_kses_post($body); ?></div>
        <?php endif; ?>

        <?php if ($hasPrimary || $hasSecondary) : ?>
            <div class="agency-hero__actions">
                <?php if ($hasPrimary) : ?>
                    <a class="agency-button agency-button--primary" href="<?php echo esc_url($primaryUrl); ?>">
                        <?php echo esc_html($primaryLabel); ?>
                    </a>
                <?php endif; ?>

                <?php if ($hasSecondary) : ?>
                    <a class="agency-button agency-button--secondary" href="<?php echo esc_url($secondaryUrl); ?>">
                        <?php echo esc_html($secondaryLabel); ?>
                    </a>
                <?php endif; ?>
            </div>
        <?php endif; ?>
    </div>
</section>
