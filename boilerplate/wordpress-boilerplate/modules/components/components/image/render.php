<?php
/**
 * Responsive image render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $values
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

$src = (string) ($args['src'] ?? $values['src'] ?? '');
$eager = (bool) ($args['eager'] ?? $values['eager'] ?? false);
$caption = $text('caption');
$loading = $eager ? 'eager' : 'lazy';
?>
<figure <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by Support::attributes(). ?>>
    <div class="agency-ui-image__frame">
        <?php if ($src !== '' && $has('src')) : ?>
            <img
                class="agency-ui-image__file"
                src="<?php echo $text('src'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the url format. ?>"
                alt="<?php echo $text('alt'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the attr format. ?>"
                loading="<?php echo $loading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- fixed value. ?>"
                decoding="async"
                <?php if ($eager) : ?>fetchpriority="high"<?php endif; ?>
            >
        <?php else : ?>
            <div class="agency-ui-image__missing">
                <span class="agency-ui-image__missing-label"><?php echo $text('placeholder'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            </div>
        <?php endif; ?>
    </div>

    <?php if ($caption !== '') : ?>
        <figcaption class="agency-ui-image__caption"><?php echo $caption; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></figcaption>
    <?php endif; ?>
</figure>
