<?php
/**
 * Site footer render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'columns');
$showBrand = (bool) ($args['showBrand'] ?? true);
$showNewsletter = (bool) ($args['showNewsletter'] ?? true);
$showSocial = (bool) ($args['showSocial'] ?? true);
$showPayments = (bool) ($args['showPayments'] ?? true);
$showLegal = (bool) ($args['showLegal'] ?? true);
$showLocale = (bool) ($args['showLocale'] ?? false);
$dark = (bool) ($args['dark'] ?? false);
$showBackToTop = (bool) ($args['showBackToTop'] ?? true);

$brandName = $text('brandName');
$brandText = $text('brandText');
$logoUrl = trim((string) ($args['logoUrl'] ?? ''));
$columns = is_array($args['columns'] ?? null) ? $args['columns'] : [];
$newsletterTitle = $text('newsletterTitle');
$newsletterText = $text('newsletterText');
$newsletterAction = trim((string) ($args['newsletterAction'] ?? '#'));
$newsletterPlaceholder = $text('newsletterPlaceholder');
$newsletterLabel = $text('newsletterLabel');
$social = is_array($args['social'] ?? null) ? $args['social'] : [];
$payments = is_array($args['payments'] ?? null) ? $args['payments'] : [];
$legal = is_array($args['legal'] ?? null) ? $args['legal'] : [];
$copyright = $text('copyright');
$localeLabel = $text('localeLabel');
$localeOptions = is_array($args['localeOptions'] ?? null) ? $args['localeOptions'] : [];
$backToTopLabel = $text('backToTopLabel');
$contactEmail = trim((string) ($args['contactEmail'] ?? ''));
$contactPhone = trim((string) ($args['contactPhone'] ?? ''));

$newsletterId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-footer-newsletter-') : 'agency-ui-footer-newsletter';
$localeId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-footer-locale-') : 'agency-ui-footer-locale';

$social = array_values(array_filter($social, static fn ($item): bool => is_array($item) && (string) ($item['label'] ?? '') !== ''));
$payments = array_values(array_filter($payments, static fn ($item): bool => is_array($item) && (string) ($item['label'] ?? '') !== ''));
$legal = array_values(array_filter($legal, static fn ($item): bool => is_array($item) && (string) ($item['label'] ?? '') !== ''));
$localeOptions = array_values(array_filter($localeOptions, static fn ($item): bool => is_array($item) && (string) ($item['label'] ?? '') !== ''));

$attributes = $wrapper_attributes . ' data-agency-commerce-footer';
?>
<footer <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <div class="agency-ui-site-footer__grid">
        <?php if ($showBrand) : ?>
            <div class="agency-ui-site-footer__brand">
                <div class="agency-ui-site-footer__brand-mark">
                    <?php if ($logoUrl !== '') : ?>
                        <img src="<?php echo esc_url($logoUrl); ?>" alt="<?php echo esc_attr(trim(wp_strip_all_tags((string) ($args['brandName'] ?? '')))); ?>" width="180" height="48" loading="lazy" decoding="async">
                    <?php else : ?>
                        <span class="agency-ui-site-footer__brand-name"><?php echo $brandName; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                    <?php endif; ?>
                </div>

                <?php if ($brandText !== '') : ?>
                    <p class="agency-ui-site-footer__brand-text"><?php echo $brandText; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                <?php endif; ?>

                <?php if ($contactEmail !== '' || $contactPhone !== '') : ?>
                    <div class="agency-ui-site-footer__contact">
                        <?php if ($contactEmail !== '') : ?>
                            <a href="mailto:<?php echo esc_attr($contactEmail); ?>">
                                <?php echo $icon('mail'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                                <span><?php echo esc_html($contactEmail); ?></span>
                            </a>
                        <?php endif; ?>
                        <?php if ($contactPhone !== '') : ?>
                            <a href="tel:<?php echo esc_attr(preg_replace('/[^0-9+]/', '', $contactPhone)); ?>">
                                <?php echo $icon('phone'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                                <span><?php echo esc_html($contactPhone); ?></span>
                            </a>
                        <?php endif; ?>
                    </div>
                <?php endif; ?>
            </div>
        <?php endif; ?>

        <?php if ($columns !== []) : ?>
            <nav class="agency-ui-site-footer__columns" aria-label="<?php echo esc_attr__('Footer navigation', 'agency-components'); ?>">
                <?php foreach ($columns as $column) : ?>
                    <?php
                    if (!is_array($column)) {
                        continue;
                    }
                    $columnTitle = isset($column['title']) && is_scalar($column['title']) ? trim((string) $column['title']) : '';
                    $links = isset($column['links']) && is_array($column['links']) ? $column['links'] : [];
                    if ($columnTitle === '' && $links === []) {
                        continue;
                    }
                    ?>
                    <div class="agency-ui-site-footer__column">
                        <?php if ($columnTitle !== '') : ?>
                            <h3 class="agency-ui-site-footer__column-title"><?php echo esc_html($columnTitle); ?></h3>
                        <?php endif; ?>
                        <?php if ($links !== []) : ?>
                            <ul class="agency-ui-site-footer__links">
                                <?php foreach ($links as $link) : ?>
                                    <?php
                                    if (!is_array($link)) {
                                        continue;
                                    }
                                    $linkLabel = isset($link['label']) && is_scalar($link['label']) ? trim((string) $link['label']) : '';
                                    $linkUrl = isset($link['url']) && is_scalar($link['url']) ? (string) $link['url'] : '';
                                    if ($linkLabel === '') {
                                        continue;
                                    }
                                    ?>
                                    <li><a href="<?php echo esc_url($linkUrl); ?>"><?php echo esc_html($linkLabel); ?></a></li>
                                <?php endforeach; ?>
                            </ul>
                        <?php endif; ?>
                    </div>
                <?php endforeach; ?>
            </nav>
        <?php endif; ?>

        <?php if ($showNewsletter) : ?>
            <div class="agency-ui-site-footer__newsletter">
                <?php if ($newsletterTitle !== '') : ?>
                    <h2 class="agency-ui-site-footer__newsletter-title"><?php echo $newsletterTitle; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
                <?php endif; ?>
                <?php if ($newsletterText !== '') : ?>
                    <p class="agency-ui-site-footer__newsletter-text"><?php echo $newsletterText; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                <?php endif; ?>

                <form class="agency-ui-site-footer__form" action="<?php echo esc_url($newsletterAction); ?>" method="post">
                    <label class="agency-ui-site-footer__label" for="<?php echo esc_attr($newsletterId); ?>"><?php echo esc_html__('Email address', 'agency-components'); ?></label>
                    <div class="agency-ui-site-footer__field">
                        <input
                            class="agency-ui-site-footer__input"
                            id="<?php echo esc_attr($newsletterId); ?>"
                            name="email"
                            type="email"
                            autocomplete="email"
                            placeholder="<?php echo esc_attr(trim(wp_strip_all_tags((string) ($args['newsletterPlaceholder'] ?? '')))); ?>"
                            required
                        >
                        <button class="agency-ui-site-footer__submit" type="submit"><?php echo $newsletterLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></button>
                    </div>
                </form>
            </div>
        <?php endif; ?>
    </div>

    <?php if (($showSocial && $social !== []) || ($showPayments && $payments !== []) || ($showLocale && $localeOptions !== [])) : ?>
        <div class="agency-ui-site-footer__middle">
            <?php if ($showSocial && $social !== []) : ?>
                <div class="agency-ui-site-footer__social">
                    <?php foreach ($social as $item) : ?>
                        <?php
                        $label = (string) ($item['label'] ?? '');
                        $url = (string) ($item['url'] ?? '#');
                        $iconName = (string) ($item['icon'] ?? 'share');
                        ?>
                        <a href="<?php echo esc_url($url); ?>" aria-label="<?php echo esc_attr($label); ?>">
                            <?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                        </a>
                    <?php endforeach; ?>
                </div>
            <?php endif; ?>

            <?php if ($showPayments && $payments !== []) : ?>
                <div class="agency-ui-site-footer__payments" aria-label="<?php echo esc_attr__('Accepted payment methods', 'agency-components'); ?>">
                    <?php foreach ($payments as $item) : ?>
                        <span class="agency-ui-site-footer__payment">
                            <?php echo $icon((string) ($item['icon'] ?? 'credit-card')); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                            <span><?php echo esc_html((string) ($item['label'] ?? '')); ?></span>
                        </span>
                    <?php endforeach; ?>
                </div>
            <?php endif; ?>

            <?php if ($showLocale && $localeOptions !== []) : ?>
                <div class="agency-ui-site-footer__locale">
                    <label class="agency-ui-site-footer__label" for="<?php echo esc_attr($localeId); ?>"><?php echo $localeLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                    <select id="<?php echo esc_attr($localeId); ?>" class="agency-ui-site-footer__select">
                        <?php foreach ($localeOptions as $option) : ?>
                            <option value="<?php echo esc_attr((string) ($option['value'] ?? '')); ?>"><?php echo esc_html((string) ($option['label'] ?? '')); ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
            <?php endif; ?>
        </div>
    <?php endif; ?>

    <?php if ($showLegal || $showBackToTop) : ?>
        <div class="agency-ui-site-footer__legal">
            <?php if ($showLegal) : ?>
                <?php if ($copyright !== '') : ?>
                    <p class="agency-ui-site-footer__copyright"><?php echo $copyright; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                <?php endif; ?>
                <?php if ($legal !== []) : ?>
                    <ul class="agency-ui-site-footer__legal-links">
                        <?php foreach ($legal as $link) : ?>
                            <li><a href="<?php echo esc_url((string) ($link['url'] ?? '#')); ?>"><?php echo esc_html((string) ($link['label'] ?? '')); ?></a></li>
                        <?php endforeach; ?>
                    </ul>
                <?php endif; ?>
            <?php endif; ?>

            <?php if ($showBackToTop) : ?>
                <a class="agency-ui-site-footer__top" href="#top">
                    <?php echo $backToTopLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                    <?php echo $icon('arrow-up-right'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </a>
            <?php endif; ?>
        </div>
    <?php endif; ?>
</footer>
