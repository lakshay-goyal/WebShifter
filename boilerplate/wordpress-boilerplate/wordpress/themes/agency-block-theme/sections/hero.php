<?php
if (!defined('ABSPATH')) { exit; }
$collection = !empty($args['collection']) ? \Agency\Modules\Commerce\Collections::find((string) $args['collection']) : (\Agency\Modules\Commerce\Collections::all(1)[0] ?? null);
$title = !empty($args['title']) ? $args['title'] : ($collection['title'] ?? get_bloginfo('name'));
$image = !empty($args['image']) ? $args['image'] : ($collection['image'] ?? '');
$description = !empty($args['description']) ? $args['description'] : ($collection['description'] ?? '');
$variant = $args['variant'] ?? 'auto';
if ($variant === 'auto') { $variant = $image ? 'overlay' : 'minimal'; }
$variant = in_array($variant, ['minimal', 'overlay', 'split', 'centered', 'compact'], true) ? $variant : 'minimal';
$align = ($args['align'] ?? 'start') === 'center' ? 'center' : 'start';
echo agency_component('hero', [
    'variant' => $variant,
    'title' => $title,
    'titleAs' => 'h1',
    'description' => $description,
    'image' => $image,
    'imageAlt' => (string) ($args['imageAlt'] ?? ''),
    // srcset via wp_get_attachment_image() when the image is the collection's own attachment.
    'imageId' => !empty($args['imageId']) ? absint($args['imageId']) : (empty($args['image']) ? (int) ($collection['imageId'] ?? 0) : 0),
    'actionLabel' => !empty($args['actionLabel']) ? $args['actionLabel'] : __('Shop now', 'agency-block-theme'),
    'actionUrl' => !empty($args['actionUrl']) ? $args['actionUrl'] : ($collection['url'] ?? home_url('/collections/')),
    'secondaryActionLabel' => (string) ($args['secondaryActionLabel'] ?? ''),
    'secondaryActionUrl' => (string) ($args['secondaryActionUrl'] ?? ''),
    'eyebrow' => (string) ($args['eyebrow'] ?? ''),
    'tone' => (string) ($args['tone'] ?? 'transparent'),
    'align' => $align,
    'mediaPosition' => (string) ($args['mediaPosition'] ?? 'end'),
]);
