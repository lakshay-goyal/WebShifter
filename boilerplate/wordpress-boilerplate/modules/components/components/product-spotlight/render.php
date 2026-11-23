<?php
/**
 * Product spotlight render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $has
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'split');
$mediaPosition = (string) ($args['mediaPosition'] ?? 'start');
$showGallery = (bool) ($args['showGallery'] ?? true);
$showFeatures = (bool) ($args['showFeatures'] ?? true);
$showPrice = (bool) ($args['showPrice'] ?? true);
$actionMode = (string) ($args['actionMode'] ?? 'link');
$priceCurrentValue = (string) ($args['priceCurrentValue'] ?? '');
$priceCompareValue = (string) ($args['priceCompareValue'] ?? '');

$eyebrow = $text('eyebrow');
$title = $text('title');
$description = $text('description');
$gallery = is_array($slots['gallery'] ?? null) ? $slots['gallery'] : [];
$badges = is_array($slots['badges'] ?? null) ? $slots['badges'] : [];
$features = is_array($slots['features'] ?? null) ? $slots['features'] : [];
$actionLabel = (string) ($args['actionLabel'] ?? '');
$actionUrl = trim((string) ($args['actionUrl'] ?? ''));
$formAction = trim((string) ($args['formAction'] ?? ''));
$actionContent = $text('actionContent');

$cleanGallery = [];
foreach ($gallery as $image) {
    if (!is_array($image)) {
        continue;
    }
    $src = isset($image['src']) && is_scalar($image['src']) ? trim((string) $image['src']) : '';
    if ($src === '') {
        continue;
    }
    $cleanGallery[] = [
        'src' => $src,
        'alt' => isset($image['alt']) && is_scalar($image['alt']) ? (string) $image['alt'] : '',
        'width' => isset($image['width']) && is_numeric($image['width']) ? max(0, (int) $image['width']) : 0,
        'height' => isset($image['height']) && is_numeric($image['height']) ? max(0, (int) $image['height']) : 0,
    ];
}
$mainImage = $cleanGallery[0] ?? null;
$secondaryImages = $showGallery ? array_slice($cleanGallery, 1) : [];
$titleText = trim(wp_strip_all_tags((string) ($args['title'] ?? '')));
$titleId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-product-spotlight-title-') : 'agency-ui-product-spotlight-title';
$attributes = $wrapper_attributes;
if ($titleText !== '') {
    $attributes .= ' aria-labelledby="' . esc_attr($titleId) . '"';
}
?>
<section <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <div class="agency-ui-product-spotlight__layout">
        <div class="agency-ui-product-spotlight__media" data-media-position="<?php echo esc_attr($mediaPosition); ?>">
            <?php if ($badges !== []) : ?>
                <div class="agency-ui-product-spotlight__badges">
                    <?php foreach ($badges as $badge) : ?>
                        <?php
                        if (!is_array($badge) || !isset($badge['label']) || !is_scalar($badge['label']) || trim((string) $badge['label']) === '') {
                            continue;
                        }
                        echo $component('badge', [
                            'label' => (string) $badge['label'],
                            'tone' => isset($badge['tone']) && is_scalar($badge['tone']) ? (string) $badge['tone'] : 'neutral',
                            'variant' => isset($badge['variant']) && is_scalar($badge['variant']) ? (string) $badge['variant'] : 'soft',
                            'iconName' => isset($badge['iconName']) && is_scalar($badge['iconName']) ? (string) $badge['iconName'] : '',
                            'size' => 'sm',
                        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the badge component.
                        ?>
                    <?php endforeach; ?>
                </div>
            <?php endif; ?>

            <div class="agency-ui-product-spotlight__lead">
                <?php if ($mainImage !== null) : ?>
                    <img
                        src="<?php echo esc_url($mainImage['src']); ?>"
                        alt="<?php echo esc_attr($mainImage['alt']); ?>"
                        <?php echo $mainImage['width'] > 0 ? 'width="' . esc_attr((string) $mainImage['width']) . '"' : ''; ?>
                        <?php echo $mainImage['height'] > 0 ? 'height="' . esc_attr((string) $mainImage['height']) . '"' : ''; ?>
                        loading="lazy"
                        decoding="async"
                    >
                <?php else : ?>
                    <span class="agency-ui-product-spotlight__placeholder" aria-hidden="true">
                        <?php echo $icon('package'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                    </span>
                <?php endif; ?>
            </div>

            <?php if ($secondaryImages !== []) : ?>
                <ul class="agency-ui-product-spotlight__gallery" aria-label="<?php echo esc_attr__('Additional product images', 'agency-components'); ?>">
                    <?php foreach ($secondaryImages as $image) : ?>
                        <li>
                            <img
                                src="<?php echo esc_url($image['src']); ?>"
                                alt="<?php echo esc_attr($image['alt']); ?>"
                                <?php echo $image['width'] > 0 ? 'width="' . esc_attr((string) $image['width']) . '"' : ''; ?>
                                <?php echo $image['height'] > 0 ? 'height="' . esc_attr((string) $image['height']) . '"' : ''; ?>
                                loading="lazy"
                                decoding="async"
                            >
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>
        </div>

        <div class="agency-ui-product-spotlight__body">
            <?php if ($eyebrow !== '') : ?>
                <p class="agency-ui-product-spotlight__eyebrow"><?php echo $eyebrow; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>

            <?php if ($titleText !== '') : ?>
                <h2 class="agency-ui-product-spotlight__title" id="<?php echo esc_attr($titleId); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
            <?php endif; ?>

            <?php if ($description !== '') : ?>
                <div class="agency-ui-product-spotlight__description"><?php echo $description; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with wp_kses_post. ?></div>
            <?php endif; ?>

            <?php if ($showPrice && ($has('priceCurrent') || $has('priceCompare') || $has('priceOff') || $has('priceNote'))) : ?>
                <div class="agency-ui-product-spotlight__price">
                    <?php
                    echo $component('price', [
                        'variant' => 'hero',
                        'as' => 'div',
                        'current' => (string) ($args['priceCurrent'] ?? ''),
                        'currentValue' => $priceCurrentValue,
                        'compare' => (string) ($args['priceCompare'] ?? ''),
                        'compareValue' => $priceCompareValue,
                        'off' => (string) ($args['priceOff'] ?? ''),
                        'note' => (string) ($args['priceNote'] ?? ''),
                        'showLabels' => true,
                    ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component.
                    ?>
                </div>
            <?php endif; ?>

            <?php if ($showFeatures && $features !== []) : ?>
                <ul class="agency-ui-product-spotlight__features">
                    <?php foreach ($features as $feature) : ?>
                        <?php
                        if (!is_array($feature)) {
                            continue;
                        }
                        $featureTitle = isset($feature['title']) && is_scalar($feature['title']) ? trim((string) $feature['title']) : '';
                        $featureDescription = isset($feature['description']) && is_scalar($feature['description']) ? (string) $feature['description'] : '';
                        $featureIcon = isset($feature['icon']) && is_scalar($feature['icon']) ? (string) $feature['icon'] : '';
                        if ($featureTitle === '' && $featureDescription === '') {
                            continue;
                        }
                        ?>
                        <li class="agency-ui-product-spotlight__feature">
                            <?php if ($featureIcon !== '') : ?>
                                <span class="agency-ui-product-spotlight__feature-icon" aria-hidden="true"><?php echo $icon($featureIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                            <?php endif; ?>
                            <div>
                                <?php if ($featureTitle !== '') : ?>
                                    <h3 class="agency-ui-product-spotlight__feature-title"><?php echo esc_html($featureTitle); ?></h3>
                                <?php endif; ?>
                                <?php if ($featureDescription !== '') : ?>
                                    <div class="agency-ui-product-spotlight__feature-copy"><?php echo wp_kses_post($featureDescription); ?></div>
                                <?php endif; ?>
                            </div>
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>

            <?php if ($actionMode === 'content' && $actionContent !== '') : ?>
                <div class="agency-ui-product-spotlight__action-content"><?php echo $actionContent; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sanitized by $text() with the form format. ?></div>
            <?php elseif ($actionMode === 'form' && $formAction !== '' && $actionLabel !== '') : ?>
                <form class="agency-ui-product-spotlight__form" method="post" action="<?php echo esc_url($formAction); ?>">
                    <?php echo $text('formFields'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sanitized by $text() with the form format. ?>
                    <?php
                    echo $component('button', [
                        'label' => $actionLabel,
                        'variant' => 'primary',
                        'size' => 'lg',
                        'buttonType' => 'submit',
                        'block' => true,
                    ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                    ?>
                </form>
            <?php elseif ($actionMode === 'link' && $actionUrl !== '' && $actionLabel !== '') : ?>
                <div class="agency-ui-product-spotlight__action">
                    <?php
                    echo $component('button', [
                        'label' => $actionLabel,
                        'variant' => 'primary',
                        'size' => 'lg',
                        'url' => $actionUrl,
                    ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                    ?>
                </div>
            <?php endif; ?>
        </div>
    </div>
</section>
