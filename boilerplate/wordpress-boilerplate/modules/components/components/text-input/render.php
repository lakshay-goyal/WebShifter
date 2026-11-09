<?php
/**
 * Text input render template.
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

$variant = (string) ($args['variant'] ?? 'outline');
$size = (string) ($args['size'] ?? 'md');
$inputType = (string) ($args['inputType'] ?? 'text');
$invalid = (bool) ($args['invalid'] ?? false);
$success = (bool) ($args['success'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$readonly = (bool) ($args['readonly'] ?? false);
$required = (bool) ($args['required'] ?? false);
$attached = (bool) ($args['attached'] ?? false);
$leadingIcon = (string) ($args['leadingIcon'] ?? '');

$allowedTypes = ['text', 'email', 'tel', 'password', 'number', 'url', 'search'];
if (!in_array($inputType, $allowedTypes, true)) {
    $inputType = 'text';
}

$label = $text('label');
$help = $text('help');
$error = $text('error');
$successMessage = $text('successMessage');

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
        ? wp_unique_id('agency-ui-text-input-')
        : 'agency-ui-text-input-' . wp_rand(1000, 9999);
}
$actionLabel = (string) ($args['actionLabel'] ?? $defaults['actionLabel'] ?? '');

$helpId = $inputId !== '' ? $inputId . '-help' : '';
$errorId = $inputId !== '' ? $inputId . '-error' : '';
$successId = $inputId !== '' ? $inputId . '-success' : '';

$describedBy = [];
if ($has('help') && $helpId !== '') {
    $describedBy[] = $helpId;
}
if ($invalid && $has('error') && $errorId !== '') {
    $describedBy[] = $errorId;
}
if ($success && $has('successMessage') && $successId !== '') {
    $describedBy[] = $successId;
}

$hasIcon = $leadingIcon !== '' && $leadingIcon !== 'none';
$hasAffix = $has('affixStart') || $has('affixEnd');

$groupClasses = ['agency-ui-text-input__group'];
if ($hasIcon) {
    $groupClasses[] = 'agency-ui-text-input__group--icon';
}
if ($hasAffix) {
    $groupClasses[] = 'agency-ui-text-input__group--affixed';
}
if ($attached) {
    $groupClasses[] = 'agency-ui-text-input__group--attached';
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
if ($has('autocomplete')) {
    $inputAttributes .= ' autocomplete="' . $attr('autocomplete') . '"';
}
if ($describedBy !== []) {
    $inputAttributes .= ' aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"';
}
if ($invalid) {
    $inputAttributes .= ' aria-invalid="true"';
}
if ($success) {
    $inputAttributes .= ' data-state="success"';
}
if ($required) {
    $inputAttributes .= ' required';
}
if ($disabled) {
    $inputAttributes .= ' disabled';
}
if ($readonly) {
    $inputAttributes .= ' readonly';
}
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($has('label')) : ?>
        <label class="agency-ui-text-input__label"<?php echo $inputId !== '' ? ' for="' . esc_attr($inputId) . '"' : ''; ?>><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
    <?php endif; ?>

    <div class="<?php echo esc_attr(implode(' ', $groupClasses)); ?>">
        <?php if ($hasIcon) : ?>
            <span class="agency-ui-text-input__icon" aria-hidden="true"><?php echo $icon($leadingIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
        <?php endif; ?>

        <?php if ($has('affixStart')) : ?>
            <span class="agency-ui-text-input__affix agency-ui-text-input__affix--start"><?php echo $text('affixStart'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>

        <input
            class="agency-ui-text-input__control"
            type="<?php echo esc_attr($inputType); ?>"
            <?php echo $inputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each attribute is escaped above. ?>
        >

        <?php if ($has('affixEnd')) : ?>
            <span class="agency-ui-text-input__affix agency-ui-text-input__affix--end"><?php echo $text('affixEnd'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>

        <?php if ($attached) : ?>
            <?php
            echo $component('button', [
                'label' => $actionLabel,
                'variant' => 'secondary',
                'size' => $size,
                'buttonType' => 'button',
                'disabled' => $disabled,
                'class' => 'agency-ui-text-input__attached',
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output.
            ?>
        <?php endif; ?>
    </div>

    <?php if ($has('help')) : ?>
        <p class="agency-ui-text-input__help"<?php echo $helpId !== '' ? ' id="' . esc_attr($helpId) . '"' : ''; ?>><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($invalid && $has('error')) : ?>
        <p class="agency-ui-text-input__error"<?php echo $errorId !== '' ? ' id="' . esc_attr($errorId) . '"' : ''; ?>><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($success && $has('successMessage')) : ?>
        <p class="agency-ui-text-input__success"<?php echo $successId !== '' ? ' id="' . esc_attr($successId) . '"' : ''; ?>><?php echo $successMessage; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</div>
