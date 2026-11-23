<?php
/**
 * Field render template.
 *
 * Wraps an inner control with a label, optional tag, help text, counter and a
 * validation message. The control slot is sanitised form-control markup; the
 * {{id}} placeholder receives the resolved control id so the label and message
 * ids stay in sync.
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

$variant = (string) ($args['variant'] ?? 'stacked');
$state = (string) ($args['state'] ?? 'default');
$optional = (bool) ($args['optional'] ?? false);
$counterState = (string) ($args['counterState'] ?? 'default');

$defaults = [];
foreach (['props', 'slots'] as $group) {
    foreach ((array) ($manifest[$group] ?? []) as $entry) {
        if (isset($entry['name'])) {
            $defaults[(string) $entry['name']] = $entry['default'] ?? null;
        }
    }
}
$controlId = trim((string) ($args['controlId'] ?? $defaults['controlId'] ?? ''));
if ($controlId === '') {
    $controlId = wp_unique_id('agency-ui-field-');
}

$label = $text('label');
$control = str_replace('{{id}}', esc_attr($controlId), $text('control'));
$optionalTag = $text('optionalTag');
$help = $text('help');
$error = $text('error');
$success = $text('success');
$counter = $text('counter');

$helpId = $controlId !== '' ? $controlId . '-help' : '';
$counterId = $controlId !== '' ? $controlId . '-count' : '';
$errorId = $controlId !== '' ? $controlId . '-error' : '';
$successId = $controlId !== '' ? $controlId . '-success' : '';

$hasLabel = $has('label');
$hasHelp = $has('help');
$hasCounter = $has('counter');
$hasError = $state === 'error' && $has('error');
$hasSuccess = $state === 'success' && $has('success');
$isLimit = $counterState === 'limit';
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($hasLabel) : ?>
        <label class="agency-ui-field__label"<?php echo $controlId !== '' ? ' for="' . esc_attr($controlId) . '"' : ''; ?>>
            <?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            <?php if ($optional) : ?>
                <span class="agency-ui-field__optional"><?php echo $optionalTag; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
        </label>
    <?php endif; ?>

    <div class="agency-ui-field__control">
        <?php echo $control; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sanitised by $text() with the form format and the id placeholder. ?>
    </div>

    <?php if ($hasHelp || $hasCounter) : ?>
        <p class="agency-ui-field__meta">
            <?php if ($hasHelp) : ?>
                <span class="agency-ui-field__help"<?php echo $helpId !== '' ? ' id="' . esc_attr($helpId) . '"' : ''; ?>><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
            <?php if ($hasCounter) : ?>
                <span class="agency-ui-field__counter"<?php echo $counterId !== '' ? ' id="' . esc_attr($counterId) . '"' : ''; ?> data-state="<?php echo $isLimit ? 'limit' : 'default'; ?>"><?php echo $counter; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
        </p>
    <?php endif; ?>

    <?php if ($hasError) : ?>
        <p class="agency-ui-field__error"<?php echo $errorId !== '' ? ' id="' . esc_attr($errorId) . '"' : ''; ?>>
            <span class="agency-ui-field__message-icon" aria-hidden="true"><?php echo $icon('warning'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
            <span><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </p>
    <?php endif; ?>

    <?php if ($hasSuccess) : ?>
        <p class="agency-ui-field__success"<?php echo $successId !== '' ? ' id="' . esc_attr($successId) . '"' : ''; ?>>
            <span class="agency-ui-field__message-icon" aria-hidden="true"><?php echo $icon('success'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
            <span><?php echo $success; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </p>
    <?php endif; ?>
</div>
