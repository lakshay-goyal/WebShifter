<?php
/**
 * Layered media render template.
 *
 * Layer order (back to front): colour field or scene image, decorative
 * oversized word, product cutout. Only the product carries meaning.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

$layered_eager = (bool) ($args['eager'] ?? false);
$layered_sizes = trim((string) ($args['sizes'] ?? ''));
$layered_tilt = max(-20, min(20, (int) ($args['tilt'] ?? 0)));

/**
 * Attachment images go through wp_get_attachment_image() so WordPress emits
 * srcset/sizes; plain URLs fall back to a single escaped img.
 */
$layered_image = static function (int $id, string $src, string $alt, string $class, string $loading, string $priority) use ($layered_sizes): string {
    $attributes = ['class' => $class, 'alt' => $alt, 'loading' => $loading, 'decoding' => 'async'];
    if ($priority === 'high') {
        $attributes['fetchpriority'] = 'high';
    }
    if ($layered_sizes !== '') {
        $attributes['sizes'] = $layered_sizes;
    }
    if ($id > 0 && function_exists('wp_get_attachment_image')) {
        $html = wp_get_attachment_image($id, 'large', false, $attributes);
        if (is_string($html) && $html !== '') {
            return $html;
        }
    }
    if ($src === '') {
        return '';
    }
    $html = '<img class="' . esc_attr($class) . '" src="' . esc_url($src) . '" alt="' . esc_attr($alt) . '" loading="' . esc_attr($loading) . '" decoding="async"';
    if ($priority === 'high') {
        $html .= ' fetchpriority="high"';
    }

    return $html . '>';
};

$layered_product_src = trim((string) ($args['productSrc'] ?? ''));
$layered_product_alt = trim((string) ($args['productAlt'] ?? ''));
// Editor preview only (wp-admin, or the REST block-renderer that ServerSideRender
// calls): the bundled neutral illustration, never client media. On the front end
// a block without a product renders no product layer, so the placeholder can
// never become the storefront's LCP image or carry slot alt text.
$layered_editor_preview = (function_exists('is_admin') && is_admin())
    || (defined('REST_REQUEST') && REST_REQUEST)
    || (function_exists('wp_is_json_request') && wp_is_json_request());
if ($layered_editor_preview && (int) ($args['productId'] ?? 0) <= 0 && $layered_product_src === '' && defined('AGENCY_COMPONENTS_URL') && AGENCY_COMPONENTS_URL !== '') {
    $layered_product_src = rtrim(AGENCY_COMPONENTS_URL, '/') . '/assets/product-placeholder.svg';
}

$layered_product = $layered_image(
    (int) ($args['productId'] ?? 0),
    $layered_product_src,
    $layered_product_alt,
    'agency-ui-layered-media__product',
    $layered_eager ? 'eager' : 'lazy',
    $layered_eager ? 'high' : 'auto'
);

$layered_scene = '';
if (($args['variant'] ?? 'field') === 'scene') {
    // Decorative: empty alt. Scenes behind an LCP product still load eagerly.
    $layered_scene = $layered_image(
        (int) ($args['sceneId'] ?? 0),
        trim((string) ($args['sceneSrc'] ?? '')),
        '',
        'agency-ui-layered-media__scene',
        $layered_eager ? 'eager' : 'lazy',
        'auto'
    );
}

if ($layered_product === '' && $layered_scene === '') {
    return;
}

$layered_style = '--agency-ui-layered-media-tilt: ' . $layered_tilt . 'deg;';
$layered_attributes = preg_match('/\sstyle="/', $wrapper_attributes)
    ? (string) preg_replace('/\sstyle="/', ' style="' . esc_attr($layered_style), $wrapper_attributes, 1)
    : $wrapper_attributes . ' style="' . esc_attr($layered_style) . '"';
?>
<figure <?php echo $layered_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer; tilt is an integer. ?>>
    <div class="agency-ui-layered-media__stage">
        <?php if ($layered_scene !== '') : ?>
            <?php echo $layered_scene; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by wp_get_attachment_image() or the helper above. ?>
        <?php else : ?>
            <span class="agency-ui-layered-media__field" aria-hidden="true"></span>
        <?php endif; ?>
        <?php if ($has('backdropText')) : ?>
            <span class="agency-ui-layered-media__type" aria-hidden="true"><?php echo $text('backdropText'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
        <?php echo $layered_product; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by wp_get_attachment_image() or the helper above. ?>
    </div>
    <?php if ($has('caption')) : ?>
        <figcaption class="agency-ui-layered-media__caption"><?php echo $text('caption'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></figcaption>
    <?php endif; ?>
</figure>
