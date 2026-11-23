<?php
/**
 * File input render template.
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
 */

if (!defined('ABSPATH')) {
    exit;
}

$label = $text('label');
$hint = $text('hint');
$help = $text('help');
$error = $text('error');
$name = $attr('name', (string) ($args['name'] ?? ''));
$accept = $attr('accept', (string) ($args['accept'] ?? ''));
$iconName = (string) ($args['iconName'] ?? 'upload');
$variant = (string) ($args['variant'] ?? 'outline');
$variant = in_array($variant, ['outline', 'panel', 'minimal'], true) ? $variant : 'outline';
$multiple = (bool) ($args['multiple'] ?? false);
$dragover = (bool) ($args['dragover'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$invalid = (bool) ($args['invalid'] ?? false);
$required = (bool) ($args['required'] ?? false);
$state = (string) ($args['state'] ?? 'default');
$state = in_array($state, ['default', 'uploading', 'rejected'], true) ? $state : 'default';
$files = is_array($args['files'] ?? null) ? $args['files'] : [];

$inputId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-file-input-') : 'agency-ui-file-input-' . uniqid();
$helpId = $inputId . '-help';
$errorId = $inputId . '-error';

$describedBy = [];
if ($has('help')) {
    $describedBy[] = $helpId;
}
if ($invalid && $has('error')) {
    $describedBy[] = $errorId;
}

$inputAttributes = ' id="' . esc_attr($inputId) . '" type="file"';
if ($name !== '') {
    $inputAttributes .= ' name="' . $name . '"';
}
if ($accept !== '') {
    $inputAttributes .= ' accept="' . $accept . '"';
}
if ($multiple) {
    $inputAttributes .= ' multiple';
}
if ($disabled) {
    $inputAttributes .= ' disabled';
}
if ($required) {
    $inputAttributes .= ' required';
}
if ($invalid) {
    $inputAttributes .= ' aria-invalid="true"';
}
if ($describedBy !== []) {
    $inputAttributes .= ' aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"';
}

$attributes = $wrapper_attributes;
if ($state === 'uploading') {
    $attributes .= ' aria-busy="true"';
}

$isPanel = $variant === 'panel';
$iconMarkup = $iconName !== '' ? $icon($iconName, ['class' => 'agency-ui-file-input__icon']) : '';
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($isPanel) : ?>
        <div class="agency-ui-file-input__panel">
            <label
                class="agency-ui-file-input__drop"
                for="<?php echo esc_attr($inputId); ?>"
                <?php echo $dragover ? 'data-dragover="true"' : ''; ?>
            >
                <?php if ($iconMarkup !== '') : ?>
                    <span class="agency-ui-file-input__icon-wrap" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <?php endif; ?>
                <span class="agency-ui-file-input__title"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php if ($has('hint')) : ?>
                    <span class="agency-ui-file-input__hint"><?php echo $hint; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php endif; ?>
                <input class="agency-ui-file-input__native agency-ui-visually-hidden"<?php echo $inputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built and escaped above. ?>>
            </label>
        </div>
    <?php else : ?>
        <label class="agency-ui-file-input__label" for="<?php echo esc_attr($inputId); ?>"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
        <input class="agency-ui-file-input__control"<?php echo $inputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built and escaped above. ?>>
    <?php endif; ?>

    <?php if ($has('help')) : ?>
        <p class="agency-ui-file-input__help" id="<?php echo esc_attr($helpId); ?>"><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($invalid && $has('error')) : ?>
        <p class="agency-ui-file-input__error" id="<?php echo esc_attr($errorId); ?>">
            <?php echo $icon('warning'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            <span><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </p>
    <?php endif; ?>

    <?php if ($files !== []) : ?>
        <ul class="agency-ui-file-input__list">
            <?php foreach ($files as $file) : ?>
                <?php
                if (is_string($file) || is_numeric($file)) {
                    $file = ['name' => (string) $file];
                }
                if (!is_array($file)) {
                    continue;
                }
                $fileName = isset($file['name']) && is_scalar($file['name']) ? (string) $file['name'] : 'Selected file';
                $fileSize = isset($file['size']) && is_scalar($file['size']) ? (string) $file['size'] : '';
                $filePreview = isset($file['preview']) && is_scalar($file['preview']) ? esc_url((string) $file['preview']) : '';
                $fileState = isset($file['state']) && is_scalar($file['state']) ? (string) $file['state'] : $state;
                $fileState = in_array($fileState, ['default', 'uploading', 'rejected'], true) ? $fileState : 'default';
                $progress = $file['progress'] ?? '';
                if (is_numeric($progress)) {
                    $progress .= '%';
                }
                $progress = is_string($progress) && preg_match('/^\d{1,3}(?:\.\d+)?%$/', $progress) ? $progress : '40%';
                $removeLabel = $fileState === 'uploading' ? 'Cancel the upload of ' . $fileName : 'Remove ' . $fileName;
                $removeIcon = $fileState === 'uploading' ? 'close' : 'trash';
                ?>
                <li
                    class="agency-ui-file-input__item"
                    data-state="<?php echo esc_attr($fileState); ?>"
                    <?php echo $fileState === 'uploading' ? 'aria-busy="true"' : ''; ?>
                >
                    <?php if ($filePreview !== '') : ?>
                        <img class="agency-ui-file-input__preview" src="<?php echo $filePreview; ?>" alt="">
                    <?php else : ?>
                        <span class="agency-ui-file-input__preview agency-ui-file-input__preview--empty" aria-hidden="true">
                            <?php echo $icon('upload'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                        </span>
                    <?php endif; ?>
                    <span class="agency-ui-file-input__meta">
                        <span class="agency-ui-file-input__name"><?php echo esc_html($fileName); ?></span>
                        <?php if ($fileSize !== '') : ?>
                            <span class="agency-ui-file-input__size"><?php echo esc_html($fileSize); ?></span>
                        <?php endif; ?>
                    </span>
                    <button class="agency-ui-file-input__remove" type="button" aria-label="<?php echo esc_attr($removeLabel); ?>">
                        <?php echo $icon($removeIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                    </button>
                    <?php if ($fileState === 'uploading') : ?>
                        <span class="agency-ui-file-input__progress" aria-hidden="true">
                            <span class="agency-ui-file-input__progress-fill" style="--agency-ui-file-input-progress: <?php echo esc_attr($progress); ?>"></span>
                        </span>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php endif; ?>
</div>
