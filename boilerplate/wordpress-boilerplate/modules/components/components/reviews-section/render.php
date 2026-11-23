<?php
/**
 * Reviews section render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'summary');
$state = (string) ($args['state'] ?? 'ready');
$average = (float) ($args['average'] ?? 0);
$showSummary = (bool) ($args['showSummary'] ?? true);
$showDistribution = (bool) ($args['showDistribution'] ?? true);
$showVerified = (bool) ($args['showVerified'] ?? true);
$showDates = (bool) ($args['showDates'] ?? true);
$showSources = (bool) ($args['showSources'] ?? true);
$showMedia = (bool) ($args['showMedia'] ?? true);
$showAction = (bool) ($args['showAction'] ?? true);

$title = $text('title');
$intro = $text('intro');
$averageScore = trim((string) ($args['averageScore'] ?? ''));
$reviewCount = (string) ($args['reviewCount'] ?? '');
$distribution = is_array($slots['distribution'] ?? null) ? $slots['distribution'] : [];
$reviews = is_array($slots['reviews'] ?? null) ? $slots['reviews'] : [];
$emptyLabel = $text('emptyLabel');
$loadingLabel = $text('loadingLabel');
$errorMessage = $text('errorMessage');
$actionLabel = (string) ($args['actionLabel'] ?? '');
$actionUrl = trim((string) ($args['actionUrl'] ?? ''));
$retryLabel = (string) ($args['retryLabel'] ?? '');
$retryUrl = trim((string) ($args['retryUrl'] ?? ''));
$previousLabel = (string) ($args['previousLabel'] ?? '');
$previousUrl = trim((string) ($args['previousUrl'] ?? ''));
$nextLabel = (string) ($args['nextLabel'] ?? '');
$nextUrl = trim((string) ($args['nextUrl'] ?? ''));

$cleanReviews = [];
foreach ($reviews as $review) {
    if (!is_array($review)) {
        continue;
    }
    $body = isset($review['body']) && is_scalar($review['body']) ? (string) $review['body'] : '';
    $reviewTitle = isset($review['title']) && is_scalar($review['title']) ? trim((string) $review['title']) : '';
    if ($body === '' && $reviewTitle === '') {
        continue;
    }
    $media = isset($review['media']) && is_array($review['media']) ? $review['media'] : [];
    $cleanMedia = [];
    foreach ($media as $image) {
        if (!is_array($image)) {
            continue;
        }
        $src = isset($image['src']) && is_scalar($image['src']) ? trim((string) $image['src']) : '';
        if ($src === '') {
            continue;
        }
        $cleanMedia[] = [
            'src' => $src,
            'alt' => isset($image['alt']) && is_scalar($image['alt']) ? (string) $image['alt'] : '',
            'width' => isset($image['width']) && is_numeric($image['width']) ? max(0, (int) $image['width']) : 0,
            'height' => isset($image['height']) && is_numeric($image['height']) ? max(0, (int) $image['height']) : 0,
        ];
    }
    $rating = isset($review['rating']) && is_numeric($review['rating']) ? max(0.0, min(5.0, (float) $review['rating'])) : 0.0;
    $cleanReviews[] = [
        'author' => isset($review['author']) && is_scalar($review['author']) ? (string) $review['author'] : '',
        'rating' => $rating,
        'title' => $reviewTitle,
        'body' => $body,
        'date' => isset($review['date']) && is_scalar($review['date']) ? (string) $review['date'] : '',
        'datetime' => isset($review['datetime']) && is_scalar($review['datetime']) ? (string) $review['datetime'] : '',
        'verified' => !empty($review['verified']),
        'verifiedLabel' => isset($review['verifiedLabel']) && is_scalar($review['verifiedLabel']) ? (string) $review['verifiedLabel'] : __('Verified purchase', 'agency-components'),
        'source' => isset($review['source']) && is_scalar($review['source']) ? (string) $review['source'] : '',
        'sourceUrl' => isset($review['sourceUrl']) && is_scalar($review['sourceUrl']) ? trim((string) $review['sourceUrl']) : '',
        'media' => $cleanMedia,
    ];
}

$distributionTotal = 0;
foreach ($distribution as $row) {
    if (is_array($row) && isset($row['count']) && is_numeric($row['count'])) {
        $distributionTotal += max(0, (int) $row['count']);
    }
}

$isLoading = $state === 'loading';
$isError = $state === 'error';
$isEmpty = $state === 'empty' || $cleanReviews === [];
$isReady = !$isLoading && !$isError && !$isEmpty;
$hasScore = $averageScore !== '';
$hasDistribution = $showDistribution && $distribution !== [];
$hasSummary = $showSummary && ($hasScore || $hasDistribution);
$hasAction = $showAction && $actionLabel !== '' && $actionUrl !== '';
$hasPrevious = $previousLabel !== '' && $previousUrl !== '';
$hasNext = $nextLabel !== '' && $nextUrl !== '';
$titleText = trim(wp_strip_all_tags((string) ($args['title'] ?? '')));
$titleId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-reviews-section-title-') : 'agency-ui-reviews-section-title';
$attributes = $wrapper_attributes;
if ($titleText !== '') {
    $attributes .= ' aria-labelledby="' . esc_attr($titleId) . '"';
}
if ($isLoading) {
    $attributes .= ' aria-busy="true"';
}
?>
<section <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <header class="agency-ui-reviews-section__header">
        <div class="agency-ui-reviews-section__heading">
            <?php if ($titleText !== '') : ?>
                <h2 class="agency-ui-reviews-section__title" id="<?php echo esc_attr($titleId); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
            <?php endif; ?>
            <?php if ($intro !== '') : ?>
                <div class="agency-ui-reviews-section__intro"><?php echo $intro; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with wp_kses_post. ?></div>
            <?php endif; ?>
        </div>

        <?php if ($hasAction && !$isLoading && !$isError) : ?>
            <div class="agency-ui-reviews-section__action">
                <?php
                echo $component('button', [
                    'label' => $actionLabel,
                    'url' => $actionUrl,
                    'variant' => 'outline',
                    'size' => 'md',
                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                ?>
            </div>
        <?php endif; ?>
    </header>

    <?php if ($isLoading) : ?>
        <div class="agency-ui-reviews-section__state agency-ui-reviews-section__loading" role="status">
            <span class="agency-ui-reviews-section__spinner" aria-hidden="true"></span>
            <span><?php echo $loadingLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </div>
    <?php elseif ($isError) : ?>
        <div class="agency-ui-reviews-section__state agency-ui-reviews-section__error" role="alert">
            <p><?php echo $errorMessage; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php if ($retryLabel !== '' && $retryUrl !== '') : ?>
                <a class="agency-ui-reviews-section__retry" href="<?php echo esc_url($retryUrl); ?>"><?php echo esc_html($retryLabel); ?></a>
            <?php endif; ?>
        </div>
    <?php elseif ($isEmpty) : ?>
        <p class="agency-ui-reviews-section__state agency-ui-reviews-section__empty"><?php echo $emptyLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php else : ?>
        <?php if ($hasSummary) : ?>
            <div class="agency-ui-reviews-section__summary">
                <?php if ($hasScore) : ?>
                    <div class="agency-ui-reviews-section__score">
                        <span class="agency-ui-reviews-section__average"><?php echo esc_html($averageScore); ?></span>
                        <?php
                        echo $component('rating', [
                            'variant' => 'stars',
                            'size' => 'md',
                            'value' => $average,
                            'score' => $averageScore,
                            'count' => $reviewCount,
                        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the rating component.
                        ?>
                    </div>
                <?php endif; ?>

                <?php if ($hasDistribution) : ?>
                    <ul class="agency-ui-reviews-section__distribution" aria-label="<?php echo esc_attr__('Rating distribution', 'agency-components'); ?>">
                        <?php foreach ($distribution as $row) : ?>
                            <?php
                            if (!is_array($row) || !isset($row['stars']) || !is_numeric($row['stars'])) {
                                continue;
                            }
                            $stars = max(1, min(5, (int) $row['stars']));
                            $rowCount = isset($row['count']) && is_numeric($row['count']) ? max(0, (int) $row['count']) : 0;
                            if (isset($row['percent']) && is_numeric($row['percent'])) {
                                $percent = max(0.0, min(100.0, (float) $row['percent']));
                            } else {
                                $percent = $distributionTotal > 0 ? min(100.0, ($rowCount / $distributionTotal) * 100) : 0.0;
                            }
                            $percentText = rtrim(rtrim(number_format($percent, 2, '.', ''), '0'), '.');
                            $percentText = $percentText !== '' ? $percentText : '0';
                            ?>
                            <li class="agency-ui-reviews-section__bar-row">
                                <span class="agency-ui-reviews-section__stars"><?php echo esc_html(sprintf(_n('%d star', '%d stars', $stars, 'agency-components'), $stars)); ?></span>
                                <span class="agency-ui-reviews-section__bar" aria-hidden="true">
                                    <span class="agency-ui-reviews-section__bar-fill" style="inline-size: <?php echo esc_attr($percentText); ?>%"></span>
                                </span>
                                <span class="agency-ui-reviews-section__bar-count"><?php echo esc_html(number_format_i18n($rowCount)); ?></span>
                            </li>
                        <?php endforeach; ?>
                    </ul>
                <?php endif; ?>
            </div>
        <?php endif; ?>

        <ol class="agency-ui-reviews-section__list">
            <?php foreach ($cleanReviews as $review) : ?>
                <li class="agency-ui-reviews-section__item">
                    <article class="agency-ui-reviews-section__review">
                        <header class="agency-ui-reviews-section__review-header">
                            <div class="agency-ui-reviews-section__reviewer">
                                <?php if ($review['author'] !== '') : ?>
                                    <span class="agency-ui-reviews-section__author"><?php echo esc_html($review['author']); ?></span>
                                <?php endif; ?>
                                <?php if ($showVerified && $review['verified']) : ?>
                                    <span class="agency-ui-reviews-section__verified">
                                        <?php echo $icon('check'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                                        <?php echo esc_html($review['verifiedLabel']); ?>
                                    </span>
                                <?php endif; ?>
                            </div>

                            <div class="agency-ui-reviews-section__metadata">
                                <?php if ($showDates && $review['date'] !== '') : ?>
                                    <time class="agency-ui-reviews-section__date" <?php echo $review['datetime'] !== '' ? 'datetime="' . esc_attr($review['datetime']) . '"' : ''; ?>><?php echo esc_html($review['date']); ?></time>
                                <?php endif; ?>
                                <?php if ($showSources && $review['source'] !== '') : ?>
                                    <?php if ($review['sourceUrl'] !== '') : ?>
                                        <a class="agency-ui-reviews-section__source" href="<?php echo esc_url($review['sourceUrl']); ?>"><?php echo esc_html($review['source']); ?></a>
                                    <?php else : ?>
                                        <span class="agency-ui-reviews-section__source"><?php echo esc_html($review['source']); ?></span>
                                    <?php endif; ?>
                                <?php endif; ?>
                            </div>
                        </header>

                        <?php if ($review['rating'] > 0) : ?>
                            <div class="agency-ui-reviews-section__review-rating">
                                <?php
                                echo $component('rating', [
                                    'variant' => 'compact',
                                    'size' => 'xs',
                                    'value' => $review['rating'],
                                    'score' => number_format($review['rating'], 1, '.', ''),
                                    'count' => '',
                                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the rating component.
                                ?>
                            </div>
                        <?php endif; ?>

                        <?php if ($review['title'] !== '') : ?>
                            <h3 class="agency-ui-reviews-section__review-title"><?php echo esc_html($review['title']); ?></h3>
                        <?php endif; ?>

                        <?php if ($review['body'] !== '') : ?>
                            <div class="agency-ui-reviews-section__review-body"><?php echo wp_kses_post($review['body']); ?></div>
                        <?php endif; ?>

                        <?php if ($showMedia && $review['media'] !== []) : ?>
                            <ul class="agency-ui-reviews-section__media" aria-label="<?php echo esc_attr__('Review media', 'agency-components'); ?>">
                                <?php foreach ($review['media'] as $image) : ?>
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
                    </article>
                </li>
            <?php endforeach; ?>
        </ol>

        <?php if ($hasPrevious || $hasNext) : ?>
            <nav class="agency-ui-reviews-section__pagination" aria-label="<?php echo esc_attr__('Review pages', 'agency-components'); ?>">
                <?php if ($hasPrevious) : ?>
                    <a class="agency-ui-reviews-section__previous" href="<?php echo esc_url($previousUrl); ?>" rel="prev"><?php echo esc_html($previousLabel); ?></a>
                <?php endif; ?>
                <?php if ($hasNext) : ?>
                    <a class="agency-ui-reviews-section__next" href="<?php echo esc_url($nextUrl); ?>" rel="next"><?php echo esc_html($nextLabel); ?></a>
                <?php endif; ?>
            </nav>
        <?php endif; ?>
    <?php endif; ?>
</section>
