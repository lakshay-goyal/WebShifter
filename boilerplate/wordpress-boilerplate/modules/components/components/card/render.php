<?php
/**
 * Card render template.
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

$title = $text('title');
$description = $text('description');
$content = $text('content');
$footer = $text('footer');

$level = (int) ($args['headingLevel'] ?? $values['headingLevel'] ?? 3);
$level = max(2, min(6, $level));
$heading = 'h' . $level;

$imageSrc = (string) ($args['imageSrc'] ?? $values['imageSrc'] ?? '');
$imageAlt = (string) ($args['imageAlt'] ?? $values['imageAlt'] ?? '');
$badgeLabel = (string) ($args['badgeLabel'] ?? $values['badgeLabel'] ?? '');
$avatarSrc = (string) ($args['avatarSrc'] ?? $values['avatarSrc'] ?? '');
$avatarAlt = (string) ($args['avatarAlt'] ?? $values['avatarAlt'] ?? '');
$avatarInitials = (string) ($args['avatarInitials'] ?? $values['avatarInitials'] ?? '');
$actionLabel = (string) ($args['actionLabel'] ?? $values['actionLabel'] ?? '');
$actionUrl = (string) ($args['actionUrl'] ?? $values['actionUrl'] ?? '');

$hasImage = $has('imageSrc');
$hasBadge = $has('badgeLabel');
$hasAvatar = $has('avatarSrc') || $has('avatarInitials');
$hasAction = $has('actionLabel');

$imageArgs = [
    'ratio' => (string) ($args['imageRatio'] ?? $values['imageRatio'] ?? 'wide'),
    'fit' => 'cover',
    'radius' => 'md',
    'src' => $imageSrc,
    'alt' => $imageAlt,
    'caption' => '',
];

$badgeArgs = [
    'label' => $badgeLabel,
    'tone' => (string) ($args['badgeTone'] ?? $values['badgeTone'] ?? 'sale'),
    'variant' => 'soft',
    'size' => 'sm',
];

$avatarArgs = [
    'variant' => 'circle',
    'size' => 'md',
    'status' => 'none',
    'src' => $avatarSrc,
    'alt' => $avatarAlt,
    'initials' => $avatarInitials,
];

$buttonArgs = [
    'label' => $actionLabel,
    'url' => $actionUrl,
    'variant' => 'secondary',
    'size' => 'sm',
];
?>
<article <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by Support::attributes(). ?>>
    <?php if ($hasImage) : ?>
        <div class="agency-ui-card__media">
            <?php echo $component('image', $imageArgs); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output. ?>
        </div>
    <?php endif; ?>

    <div class="agency-ui-card__header">
        <?php if ($hasAvatar) : ?>
            <div class="agency-ui-card__avatar">
                <?php echo $component('avatar', $avatarArgs); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output. ?>
            </div>
        <?php endif; ?>

        <div class="agency-ui-card__heading">
            <?php if ($hasBadge) : ?>
                <div class="agency-ui-card__badge">
                    <?php echo $component('badge', $badgeArgs); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output. ?>
                </div>
            <?php endif; ?>

            <<?php echo $heading; ?> class="agency-ui-card__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></<?php echo $heading; ?>>

            <?php if ($description !== '') : ?>
                <p class="agency-ui-card__description"><?php echo $description; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>
        </div>
    </div>

    <?php if ($content !== '') : ?>
        <div class="agency-ui-card__content"><?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- formatted by $text() with wp_kses_post(). ?></div>
    <?php endif; ?>

    <?php if ($footer !== '' || $hasAction) : ?>
        <div class="agency-ui-card__footer">
            <?php if ($footer !== '') : ?>
                <span class="agency-ui-card__footer-text"><?php echo $footer; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>

            <?php if ($hasAction) : ?>
                <div class="agency-ui-card__actions">
                    <?php echo $component('button', $buttonArgs); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output. ?>
                </div>
            <?php endif; ?>
        </div>
    <?php endif; ?>
</article>
