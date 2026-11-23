<?php
/**
 * Search input render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $attr
 * @var callable $has
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'bar');
$size = (string) ($args['size'] ?? 'md');
$position = (string) ($args['position'] ?? 'static');
$busy = (bool) ($args['busy'] ?? false);
$clearable = (bool) ($args['clearable'] ?? false);

$label = $text('label');
$placeholder = $text('placeholder');
$submitLabel = $text('submitLabel');
$clearLabel = $text('clearLabel');
$status = $text('status');
$suggestionsHeading = $text('suggestionsHeading');

$defaults = [];
foreach (['props', 'slots'] as $group) {
    foreach ((array) ($manifest[$group] ?? []) as $entry) {
        if (isset($entry['name'])) {
            $defaults[(string) $entry['name']] = $entry['default'] ?? null;
        }
    }
}
$inputId = (string) ($args['inputId'] ?? $defaults['inputId'] ?? '');
if ($inputId === '') {
    $inputId = function_exists('wp_unique_id')
        ? wp_unique_id('agency-ui-search-input-')
        : 'agency-ui-search-input-' . wp_rand(1000, 9999);
}
$action = (string) ($args['action'] ?? $defaults['action'] ?? '');
$ariaLabel = (string) ($args['ariaLabel'] ?? $defaults['ariaLabel'] ?? '');
$rawSuggestions = $args['suggestions'] ?? $defaults['suggestions'] ?? [];
if (is_string($rawSuggestions)) {
    $decodedSuggestions = json_decode($rawSuggestions, true);
    $rawSuggestions = is_array($decodedSuggestions) ? $decodedSuggestions : [];
}
$suggestions = is_array($rawSuggestions) ? $rawSuggestions : [];

$formAttributes = ' role="search" method="get"';
if ($action !== '') {
    $formAttributes .= ' action="' . esc_url($action) . '"';
}
if ($ariaLabel !== '') {
    $formAttributes .= ' aria-label="' . esc_attr($ariaLabel) . '"';
}
if ($busy) {
    $formAttributes .= ' aria-busy="true"';
}

$inputAttributes = '';
if ($inputId !== '') {
    $inputAttributes .= ' id="' . esc_attr($inputId) . '"';
}
if ($has('name')) {
    $inputAttributes .= ' name="' . $attr('name') . '"';
}
if ($has('value')) {
    $inputAttributes .= ' value="' . $attr('value') . '"';
}
if ($has('placeholder')) {
    $inputAttributes .= ' placeholder="' . $attr('placeholder') . '"';
}

$submitVariant = $variant === 'minimal' ? 'ghost' : 'primary';
$headingId = $inputId !== '' ? $inputId . '-suggestions-heading' : '';
$panelId = $inputId !== '' ? $inputId . '-suggestions' : '';
?>
<form <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?><?php echo $formAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each attribute is escaped above. ?>>
    <div class="agency-ui-search-input__field">
        <?php if ($has('label')) : ?>
            <label class="agency-ui-search-input__label"<?php echo $inputId !== '' ? ' for="' . esc_attr($inputId) . '"' : ''; ?>><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
        <?php endif; ?>

        <div class="agency-ui-search-input__group">
            <span class="agency-ui-search-input__icon" aria-hidden="true"><?php echo $icon('search'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>

            <input
                class="agency-ui-search-input__control"
                type="search"
                <?php echo $inputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each attribute is escaped above. ?>
            >

            <?php if ($clearable) : ?>
                <button class="agency-ui-search-input__clear" type="reset" aria-label="<?php echo esc_attr($clearLabel); ?>">
                    <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </button>
            <?php endif; ?>
        </div>
    </div>

    <?php
    echo $component('button', [
        'label' => $submitLabel,
        'variant' => $submitVariant,
        'size' => $size,
        'buttonType' => 'submit',
        'class' => 'agency-ui-search-input__submit',
    ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output.
    ?>

    <?php if ($has('status')) : ?>
        <p class="agency-ui-search-input__status" role="status"><?php echo $status; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($suggestions !== []) : ?>
        <div
            class="agency-ui-search-input__suggestions"
            <?php echo $panelId !== '' ? 'id="' . esc_attr($panelId) . '"' : ''; ?>
            data-position="<?php echo esc_attr($position); ?>"
            <?php echo ($headingId !== '' && $has('suggestionsHeading')) ? 'aria-labelledby="' . esc_attr($headingId) . '"' : ''; ?>
        >
            <?php if ($has('suggestionsHeading')) : ?>
                <p class="agency-ui-search-input__suggestions-heading"<?php echo $headingId !== '' ? ' id="' . esc_attr($headingId) . '"' : ''; ?>><?php echo $suggestionsHeading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>
            <ul class="agency-ui-search-input__suggestions-list">
                <?php foreach ($suggestions as $suggestion) : ?>
                    <?php
                    if (!is_array($suggestion)) {
                        continue;
                    }
                    $suggestionLabel = (string) ($suggestion['label'] ?? '');
                    if ($suggestionLabel === '') {
                        continue;
                    }
                    $suggestionUrl = (string) ($suggestion['url'] ?? '');
                    $suggestionMeta = (string) ($suggestion['meta'] ?? '');
                    $suggestionPrice = (string) ($suggestion['price'] ?? '');
                    ?>
                    <li>
                        <?php if ($suggestionUrl !== '') : ?>
                            <a class="agency-ui-search-input__suggestion" href="<?php echo esc_url($suggestionUrl); ?>">
                        <?php else : ?>
                            <span class="agency-ui-search-input__suggestion">
                        <?php endif; ?>
                            <span class="agency-ui-search-input__suggestion-body">
                                <span class="agency-ui-search-input__suggestion-label"><?php echo esc_html($suggestionLabel); ?></span>
                                <?php if ($suggestionMeta !== '') : ?>
                                    <span class="agency-ui-search-input__suggestion-meta"><?php echo esc_html($suggestionMeta); ?></span>
                                <?php endif; ?>
                            </span>
                            <?php if ($suggestionPrice !== '') : ?>
                                <span class="agency-ui-search-input__suggestion-price"><?php echo esc_html($suggestionPrice); ?></span>
                            <?php endif; ?>
                        <?php if ($suggestionUrl !== '') : ?>
                            </a>
                        <?php else : ?>
                            </span>
                        <?php endif; ?>
                    </li>
                <?php endforeach; ?>
            </ul>
        </div>
    <?php endif; ?>
</form>
