<?php
/**
 * Avatar render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $values
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $component
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? $values['variant'] ?? 'circle');
$size = (string) ($args['size'] ?? $values['size'] ?? 'md');
$src = (string) ($args['src'] ?? $values['src'] ?? '');
$alt = (string) ($args['alt'] ?? $values['alt'] ?? '');
$initials = (string) ($args['initials'] ?? $values['initials'] ?? '');
$ariaLabel = trim((string) ($args['ariaLabel'] ?? $values['ariaLabel'] ?? ''));
$more = (string) ($args['more'] ?? $values['more'] ?? '');
$items = is_array($args['items'] ?? $values['items'] ?? null) ? ($args['items'] ?? $values['items']) : [];

$attributes = $wrapper_attributes;
if ($ariaLabel !== '') {
    $attributes .= ' role="img" aria-label="' . esc_attr($ariaLabel) . '"';
} elseif ($variant === 'group') {
    $attributes .= ' aria-hidden="true"';
}
?>
<span <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by Support::attributes(). ?>>
    <?php if ($variant === 'group') : ?>
        <?php
        $stack = $items;
        if ($stack === []) {
            $stack = [[
                'src' => $src,
                'alt' => $alt,
                'initials' => $initials,
            ]];
        }
        ?>
        <?php foreach ($stack as $item) : ?>
            <?php
            if (!is_array($item)) {
                continue;
            }
            $childArgs = [
                'variant' => 'circle',
                'size' => $size,
                'status' => 'none',
                'src' => is_scalar($item['src'] ?? null) ? (string) $item['src'] : '',
                'alt' => is_scalar($item['alt'] ?? null) ? (string) $item['alt'] : '',
                'initials' => is_scalar($item['initials'] ?? null) ? (string) $item['initials'] : '',
            ];
            echo $component('avatar', $childArgs); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output.
            ?>
        <?php endforeach; ?>

        <?php if ($more !== '') : ?>
            <span class="agency-ui-avatar__more" aria-hidden="true"><?php echo $text('more'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
    <?php else : ?>
        <span class="agency-ui-avatar__initials" aria-hidden="true"><?php echo $text('initials'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>

        <?php if ($src !== '' && $has('src')) : ?>
            <img
                class="agency-ui-avatar__image"
                src="<?php echo $text('src'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the url format. ?>"
                alt="<?php echo $text('alt'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the attr format. ?>"
                loading="lazy"
                decoding="async"
            >
        <?php endif; ?>
    <?php endif; ?>
</span>
