<?php
/**
 * Reviews summary render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$showDistribution = (bool) ($args['showDistribution'] ?? true);
$showPhotos = (bool) ($args['showPhotos'] ?? false);
$showVerified = (bool) ($args['showVerified'] ?? true);
$showForm = (bool) ($args['showForm'] ?? true);
$showSort = (bool) ($args['showSort'] ?? true);
$average = trim((string) ($args['average'] ?? '0'));
$count = trim((string) ($args['count'] ?? ''));

$distribution = is_array($args['distribution'] ?? null) ? $args['distribution'] : [];
$reviews = is_array($args['reviews'] ?? null) ? $args['reviews'] : [];
$writeLabel = $text('writeLabel');
$writeUrl = trim((string) ($args['writeUrl'] ?? ''));
$sortLabel = $text('sortLabel');
$sortOptions = is_array($args['sortOptions'] ?? null) ? $args['sortOptions'] : [];
$emptyLabel = $text('emptyLabel');
$loadMoreLabel = $text('loadMoreLabel');
$loadMoreUrl = trim((string) ($args['loadMoreUrl'] ?? ''));

$sortId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-reviews-sort-') : 'agency-ui-reviews-sort';
$averageValue = is_numeric($average) ? (float) $average : 0.0;
?>
<section <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <div class="agency-ui-reviews-summary__summary">
        <div class="agency-ui-reviews-summary__score">
            <span class="agency-ui-reviews-summary__average"><?php echo esc_html($average); ?></span>
            <?php
            echo $component('rating', [
                'variant' => 'stars',
                'size' => 'md',
                'value' => $averageValue,
                'score' => $average,
                'count' => $count,
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the rating component.
            ?>
        </div>

        <?php if ($showDistribution && $distribution !== []) : ?>
            <ul class="agency-ui-reviews-summary__distribution" aria-label="<?php echo esc_attr__('Rating distribution', 'agency-components'); ?>">
                <?php foreach ($distribution as $row) : ?>
                    <?php
                    if (!is_array($row)) {
                        continue;
                    }
                    $stars = (int) ($row['stars'] ?? 0);
                    $rowCount = (int) ($row['count'] ?? 0);
                    $percent = max(0, min(100, (int) ($row['percent'] ?? 0)));
                    ?>
                    <li class="agency-ui-reviews-summary__bar-row">
                        <span class="agency-ui-reviews-summary__stars"><?php echo esc_html(sprintf(_n('%d star', '%d stars', $stars, 'agency-components'), $stars)); ?></span>
                        <span class="agency-ui-reviews-summary__bar" aria-hidden="true">
                            <span class="agency-ui-reviews-summary__bar-fill" style="inline-size: <?php echo esc_attr((string) $percent); ?>%"></span>
                        </span>
                        <span class="agency-ui-reviews-summary__bar-count"><?php echo esc_html(number_format_i18n($rowCount)); ?></span>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>

        <div class="agency-ui-reviews-summary__summary-actions">
            <?php if ($showForm && $writeLabel !== '' && $writeUrl !== '') : ?>
                <a class="agency-ui-reviews-summary__write" href="<?php echo esc_url($writeUrl); ?>"><?php echo $writeLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
            <?php endif; ?>

            <?php if ($showSort && $sortOptions !== []) : ?>
                <form class="agency-ui-reviews-summary__sort" method="get" action="">
                    <label class="agency-ui-reviews-summary__sort-label" for="<?php echo esc_attr($sortId); ?>"><?php echo $sortLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                    <select class="agency-ui-reviews-summary__select" id="<?php echo esc_attr($sortId); ?>" name="review_orderby" data-agency-commerce-review-sort>
                        <?php foreach ($sortOptions as $option) : ?>
                            <?php
                            if (!is_array($option)) {
                                continue;
                            }
                            $value = (string) ($option['value'] ?? '');
                            $label = (string) ($option['label'] ?? $value);
                            ?>
                            <option value="<?php echo esc_attr($value); ?>" <?php echo !empty($option['selected']) ? 'selected' : ''; ?>><?php echo esc_html($label); ?></option>
                        <?php endforeach; ?>
                    </select>
                    <noscript><button type="submit"><?php echo esc_html__('Apply', 'agency-components'); ?></button></noscript>
                </form>
            <?php endif; ?>
        </div>
    </div>

    <?php if ($reviews === []) : ?>
        <p class="agency-ui-reviews-summary__empty"><?php echo $emptyLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php else : ?>
        <ol class="agency-ui-reviews-summary__list">
            <?php foreach ($reviews as $review) : ?>
                <?php
                if (!is_array($review)) {
                    continue;
                }
                $author = (string) ($review['author'] ?? '');
                $date = (string) ($review['date'] ?? '');
                $rating = (int) ($review['rating'] ?? 0);
                $reviewTitle = (string) ($review['title'] ?? '');
                $body = (string) ($review['body'] ?? '');
                $verified = !empty($review['verified']);
                $photos = is_array($review['photos'] ?? null) ? $review['photos'] : [];
                $helpful = (string) ($review['helpful'] ?? '');
                ?>
                <li class="agency-ui-reviews-summary__review">
                    <div class="agency-ui-reviews-summary__review-head">
                        <div class="agency-ui-reviews-summary__reviewer">
                            <span class="agency-ui-reviews-summary__author"><?php echo esc_html($author); ?></span>
                            <?php if ($showVerified && $verified) : ?>
                                <span class="agency-ui-reviews-summary__verified">
                                    <?php echo $icon('check'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                                    <?php echo esc_html__('Verified purchase', 'agency-components'); ?>
                                </span>
                            <?php endif; ?>
                        </div>
                        <span class="agency-ui-reviews-summary__date"><?php echo esc_html($date); ?></span>
                    </div>

                    <?php if ($rating > 0) : ?>
                        <div class="agency-ui-reviews-summary__review-rating">
                            <?php
                            echo $component('rating', [
                                'variant' => 'compact',
                                'size' => 'xs',
                                'value' => $rating,
                                'score' => (string) $rating,
                                'count' => '',
                            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the rating component.
                            ?>
                        </div>
                    <?php endif; ?>

                    <?php if ($reviewTitle !== '') : ?>
                        <h3 class="agency-ui-reviews-summary__review-title"><?php echo esc_html($reviewTitle); ?></h3>
                    <?php endif; ?>

                    <div class="agency-ui-reviews-summary__review-body"><?php echo wp_kses_post($body); ?></div>

                    <?php if ($showPhotos && $photos !== []) : ?>
                        <ul class="agency-ui-reviews-summary__photos">
                            <?php foreach ($photos as $photo) : ?>
                                <?php
                                if (!is_array($photo) || (string) ($photo['src'] ?? '') === '') {
                                    continue;
                                }
                                ?>
                                <li><img src="<?php echo esc_url((string) $photo['src']); ?>" alt="<?php echo esc_attr((string) ($photo['alt'] ?? '')); ?>" loading="lazy" decoding="async"></li>
                            <?php endforeach; ?>
                        </ul>
                    <?php endif; ?>

                    <?php if ($helpful !== '') : ?>
                        <p class="agency-ui-reviews-summary__helpful"><?php echo esc_html($helpful); ?></p>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ol>
    <?php endif; ?>

    <?php if ($loadMoreLabel !== '' && $loadMoreUrl !== '') : ?>
        <a class="agency-ui-reviews-summary__more" href="<?php echo esc_url($loadMoreUrl); ?>"><?php echo $loadMoreLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
    <?php endif; ?>
</section>
