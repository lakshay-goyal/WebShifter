<?php
/**
 * Delivery promise render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'panel');
$state = (string) ($args['state'] ?? 'default');
$pending = (bool) ($args['pending'] ?? false);
$copyRaw = trim((string) ($args['copy'] ?? ''));
$rows = is_array($args['rows'] ?? null) ? $args['rows'] : [];
$showFormProp = (bool) ($args['showForm'] ?? false);
$formAction = trim((string) ($args['formAction'] ?? ''));
$formMethod = (string) ($args['formMethod'] ?? 'get');
$inputName = trim((string) ($args['inputName'] ?? 'pincode'));
$inputId = trim((string) ($args['inputId'] ?? ''));
$inputRequired = (bool) ($args['inputRequired'] ?? true);

$title = $text('title');
$note = $text('note');
$action = $text('action');
$pincodeLabel = $text('pincodeLabel');
$pincodePlaceholder = $text('pincodePlaceholder');
$submitLabel = $text('submitLabel');
$result = $text('result');

$isCompact = $variant === 'compact';
$showTitle = in_array($variant, ['panel', 'soft'], true);
$showForm = $showFormProp || $variant === 'pincode';
$method = $formMethod === 'post' ? 'post' : 'get';

$unknownCopy = 'Enter a PIN code to see delivery options, fees and the returns window.';
$copyText = $copyRaw !== '' ? $copyRaw : ($state === 'unknown' ? $unknownCopy : '');
$displayRows = ($state === 'unknown' && $copyRaw === '') ? [] : $rows;

$inputId = preg_replace('/[^A-Za-z0-9_-]/', '-', $inputId) ?? '';
if ($inputId === '') {
    $inputId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-delivery-pincode-') : 'agency-ui-delivery-pincode';
}
$resultId = $inputId . '-result';

if ($inputName === '') {
    $inputName = 'pincode';
}

$tag = in_array($variant, ['compact', 'inline'], true) ? 'div' : 'aside';

$attributes = $wrapper_attributes;
if ($pending) {
    $attributes .= ' aria-busy="true"';
}

$firstRow = [];
foreach ($displayRows as $candidate) {
    if (is_array($candidate)) {
        $firstRow = $candidate;
        break;
    }
}
$compactValue = $copyText !== '' ? $copyText : (isset($firstRow['value']) && is_scalar($firstRow['value']) ? trim((string) $firstRow['value']) : '');
$compactIcon = isset($firstRow['icon']) && is_scalar($firstRow['icon']) ? trim((string) $firstRow['icon']) : '';
$formActionAttr = $formAction !== '' ? ' action="' . esc_url($formAction) . '"' : '';
?>
<<?php echo $tag; ?> <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($showTitle && $title !== '') : ?>
        <h3 class="agency-ui-delivery-promise__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h3>
    <?php endif; ?>

    <?php if ($isCompact) : ?>
        <?php if ($compactValue !== '') : ?>
            <?php if ($compactIcon !== '') : ?>
                <span class="agency-ui-delivery-promise__icon" aria-hidden="true"><?php echo $icon($compactIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
            <?php endif; ?>
            <span class="agency-ui-delivery-promise__value"><?php echo esc_html($compactValue); ?></span>
        <?php endif; ?>
    <?php elseif ($displayRows !== []) : ?>
        <ul class="agency-ui-delivery-promise__list">
            <?php foreach ($displayRows as $row) : ?>
                <?php
                if (!is_array($row)) {
                    continue;
                }
                $rowIcon = isset($row['icon']) && is_scalar($row['icon']) ? trim((string) $row['icon']) : '';
                $rowLabel = isset($row['label']) && is_scalar($row['label']) ? trim((string) $row['label']) : '';
                $rowValue = isset($row['value']) && is_scalar($row['value']) ? trim((string) $row['value']) : '';
                $rowEmphasis = isset($row['emphasis']) && is_scalar($row['emphasis']) ? trim((string) $row['emphasis']) : '';
                $rowAction = isset($row['action']) && is_scalar($row['action']) ? trim((string) $row['action']) : '';
                if ($rowLabel === '' && $rowValue === '' && $rowEmphasis === '') {
                    continue;
                }
                ?>
                <li class="agency-ui-delivery-promise__row">
                    <?php if ($rowIcon !== '') : ?>
                        <span class="agency-ui-delivery-promise__icon" aria-hidden="true"><?php echo $icon($rowIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <?php endif; ?>
                    <?php if ($rowLabel !== '') : ?>
                        <span class="agency-ui-delivery-promise__label"><?php echo esc_html($rowLabel); ?></span>
                    <?php endif; ?>
                    <?php if ($rowValue !== '' || $rowEmphasis !== '') : ?>
                        <span class="agency-ui-delivery-promise__value">
                            <?php echo esc_html($rowValue); ?>
                            <?php if ($rowEmphasis !== '') : ?>
                                <strong class="agency-ui-delivery-promise__emphasis"><?php echo esc_html($rowEmphasis); ?></strong>
                            <?php endif; ?>
                        </span>
                    <?php endif; ?>
                    <?php if ($rowAction !== '') : ?>
                        <button class="agency-ui-delivery-promise__action" type="button"><?php echo esc_html($rowAction); ?></button>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php elseif ($copyText !== '') : ?>
        <p class="agency-ui-delivery-promise__copy"><?php echo esc_html($copyText); ?></p>
    <?php endif; ?>

    <?php if ($action !== '') : ?>
        <p class="agency-ui-delivery-promise__group-action">
            <button class="agency-ui-delivery-promise__action" type="button"><?php echo $action; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></button>
        </p>
    <?php endif; ?>

    <?php if ($showForm && !$isCompact) : ?>
        <form class="agency-ui-delivery-promise__form"<?php echo $formActionAttr; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?> method="<?php echo esc_attr($method); ?>">
            <div class="agency-ui-delivery-promise__field">
                <label class="agency-ui-delivery-promise__field-label" for="<?php echo esc_attr($inputId); ?>"><?php echo $pincodeLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                <input
                    class="agency-ui-delivery-promise__input"
                    type="text"
                    id="<?php echo esc_attr($inputId); ?>"
                    name="<?php echo esc_attr($inputName); ?>"
                    inputmode="numeric"
                    autocomplete="postal-code"
                    placeholder="<?php echo $pincodePlaceholder; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the text format. ?>"
                    aria-describedby="<?php echo esc_attr($resultId); ?>"
                    <?php echo $inputRequired ? 'required' : ''; ?>
                >
            </div>
            <button class="agency-ui-delivery-promise__submit" type="submit"><?php echo $submitLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></button>
            <p class="agency-ui-delivery-promise__result" id="<?php echo esc_attr($resultId); ?>" role="status" aria-live="polite"><?php echo $result; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        </form>
    <?php endif; ?>

    <?php if ($note !== '') : ?>
        <p class="agency-ui-delivery-promise__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</<?php echo $tag; ?>>
