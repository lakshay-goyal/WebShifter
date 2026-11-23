<?php
/**
 * Textarea render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $attr
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'outline');
$rows = (int) ($args['rows'] ?? 4);
$maxlength = (int) ($args['maxlength'] ?? 0);
$resize = (string) ($args['resize'] ?? 'vertical');
$state = (string) ($args['state'] ?? 'default');
$counterState = (string) ($args['counterState'] ?? 'default');
$invalid = (bool) ($args['invalid'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$readonly = (bool) ($args['readonly'] ?? false);
$required = (bool) ($args['required'] ?? false);

$label = $text('label');
$value = $text('value');
$help = $text('help');
$error = $text('error');
$successMessage = $text('successMessage');
$counterOverride = $text('counter');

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
        ? wp_unique_id('agency-ui-textarea-')
        : 'agency-ui-textarea-' . wp_rand(1000, 9999);
}
$rawValue = (string) ($args['value'] ?? $defaults['value'] ?? '');

$helpId = $inputId !== '' ? $inputId . '-help' : '';
$counterId = $inputId !== '' ? $inputId . '-count' : '';
$errorId = $inputId !== '' ? $inputId . '-error' : '';
$successId = $inputId !== '' ? $inputId . '-success' : '';

$length = function_exists('mb_strlen') ? mb_strlen($rawValue) : strlen($rawValue);
$hasCounter = $has('counter') || $maxlength > 0;
$counterText = $has('counter') ? $counterOverride : $length . '/' . $maxlength;
$isLimit = $counterState === 'limit' || ($maxlength > 0 && $length >= $maxlength);

$describedBy = [];
if ($has('help') && $helpId !== '') {
    $describedBy[] = $helpId;
}
if ($hasCounter && $counterId !== '') {
    $describedBy[] = $counterId;
}
if ($invalid && $has('error') && $errorId !== '') {
    $describedBy[] = $errorId;
}
if ($state === 'success' && $has('successMessage') && $successId !== '') {
    $describedBy[] = $successId;
}

$textareaAttributes = '';
if ($inputId !== '') {
    $textareaAttributes .= ' id="' . esc_attr($inputId) . '"';
}
if ($has('name')) {
    $textareaAttributes .= ' name="' . $attr('name') . '"';
}
if ($has('placeholder')) {
    $textareaAttributes .= ' placeholder="' . $attr('placeholder') . '"';
}
if ($describedBy !== []) {
    $textareaAttributes .= ' aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"';
}
if ($invalid) {
    $textareaAttributes .= ' aria-invalid="true"';
}
if ($state === 'success') {
    $textareaAttributes .= ' data-state="success"';
}
if ($required) {
    $textareaAttributes .= ' required';
}
if ($disabled) {
    $textareaAttributes .= ' disabled';
}
if ($readonly) {
    $textareaAttributes .= ' readonly';
}
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($has('label')) : ?>
        <label class="agency-ui-textarea__label"<?php echo $inputId !== '' ? ' for="' . esc_attr($inputId) . '"' : ''; ?>><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
    <?php endif; ?>

    <textarea
        class="agency-ui-textarea__control"
        rows="<?php echo esc_attr((string) $rows); ?>"
        <?php echo $maxlength > 0 ? 'maxlength="' . esc_attr((string) $maxlength) . '"' : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped integer. ?>
        <?php echo $textareaAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each attribute is escaped above. ?>
    ><?php echo $value; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></textarea>

    <?php if ($has('help') || $hasCounter) : ?>
        <p class="agency-ui-textarea__meta">
            <?php if ($has('help')) : ?>
                <span class="agency-ui-textarea__help"<?php echo $helpId !== '' ? ' id="' . esc_attr($helpId) . '"' : ''; ?>><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
            <?php if ($hasCounter) : ?>
                <span class="agency-ui-textarea__counter"<?php echo $counterId !== '' ? ' id="' . esc_attr($counterId) . '"' : ''; ?> data-state="<?php echo $isLimit ? 'limit' : 'default'; ?>"><?php echo $counterText; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() or built from integers. ?></span>
            <?php endif; ?>
        </p>
    <?php endif; ?>

    <?php if ($invalid && $has('error')) : ?>
        <p class="agency-ui-textarea__error"<?php echo $errorId !== '' ? ' id="' . esc_attr($errorId) . '"' : ''; ?>><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($state === 'success' && $has('successMessage')) : ?>
        <p class="agency-ui-textarea__success"<?php echo $successId !== '' ? ' id="' . esc_attr($successId) . '"' : ''; ?>><?php echo $successMessage; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</div>
