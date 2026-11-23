<?php
/**
 * Step indicator render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $attr
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'line');
$defaultState = (string) ($args['state'] ?? 'upcoming');
$forceCurrent = (bool) ($args['current'] ?? false);
$progressLabel = $text('progressLabel');
$progressLabelPlain = trim(wp_strip_all_tags(html_entity_decode($progressLabel, ENT_QUOTES, 'UTF-8')));
$completeIcon = (string) ($args['completeIcon'] ?? 'check');
$ariaLabel = $text('ariaLabel');

$resolveArray = static function (string $name) use ($args, $manifest): array {
    $raw = $args[$name] ?? null;
    if (is_string($raw)) {
        $decoded = json_decode($raw, true);
        $raw = is_array($decoded) ? $decoded : null;
    }
    if (is_array($raw)) {
        return array_values($raw);
    }
    foreach ((array) ($manifest['slots'] ?? []) as $entry) {
        if (is_array($entry) && (string) ($entry['name'] ?? '') === $name) {
            $default = $entry['default'] ?? [];

            return is_array($default) ? array_values($default) : [];
        }
    }

    return [];
};

$allowedStates = ['complete', 'current', 'upcoming', 'error'];
$rawSteps = $resolveArray('steps');

$steps = [];
foreach ($rawSteps as $step) {
    if (!is_array($step)) {
        $step = ['label' => (string) $step];
    }
    $label = trim((string) ($step['label'] ?? ''));
    if ($label === '') {
        continue;
    }
    $state = (string) ($step['state'] ?? $defaultState);
    if (!in_array($state, $allowedStates, true)) {
        $state = 'upcoming';
    }
    $steps[] = [
        'label' => $label,
        'note' => trim((string) ($step['note'] ?? '')),
        'url' => (string) ($step['url'] ?? ''),
        'state' => $state,
        'current' => (bool) ($step['current'] ?? false),
    ];
}

$lastIndex = count($steps) - 1;
$hasCurrent = false;
foreach ($steps as $step) {
    if ($step['current']) {
        $hasCurrent = true;
        break;
    }
}

if ($forceCurrent && $lastIndex >= 0) {
    foreach ($steps as $index => $step) {
        $steps[$index]['current'] = $index === $lastIndex;
        $steps[$index]['state'] = $index === $lastIndex ? 'current' : $step['state'];
    }
} elseif (!$hasCurrent && $lastIndex >= 0) {
    $currentIndex = $lastIndex;
    foreach ($steps as $index => $step) {
        if ($step['state'] === 'current') {
            $currentIndex = $index;
            break;
        }
    }
    $steps[$currentIndex]['current'] = true;
    if ($steps[$currentIndex]['state'] !== 'error') {
        $steps[$currentIndex]['state'] = 'current';
    }
}

$seenCurrent = false;
foreach ($steps as $index => $step) {
    if ($step['current']) {
        if ($seenCurrent) {
            $steps[$index]['current'] = false;
        }
        $seenCurrent = true;
    }
}
?>
<nav <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by Support::attributes(). ?> aria-label="<?php echo $ariaLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
    <?php if ($variant === 'progress' && $progressLabelPlain !== '') : ?>
        <p class="agency-ui-stepper__progress-label" aria-live="polite"><?php echo $progressLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($steps !== []) : ?>
        <ol class="agency-ui-stepper__list">
            <?php foreach ($steps as $index => $step) : ?>
                <?php
                $isCurrent = (bool) $step['current'];
                $state = (string) $step['state'];
                $label = (string) $step['label'];
                $note = (string) $step['note'];
                $url = (string) $step['url'];
                ?>
                <li class="agency-ui-stepper__step" data-state="<?php echo esc_attr($state); ?>"<?php echo $isCurrent ? ' aria-current="step"' : ''; ?>>
                    <span class="agency-ui-stepper__marker" aria-hidden="true">
                        <span class="agency-ui-stepper__number"><?php echo esc_html((string) ($index + 1)); ?></span>
                        <span class="agency-ui-stepper__check"><?php echo $icon($completeIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    </span>
                    <span class="agency-ui-stepper__body">
                        <span class="agency-ui-stepper__label">
                            <?php if ($url !== '') : ?>
                                <a class="agency-ui-stepper__link" href="<?php echo esc_url($url); ?>"><?php echo esc_html($label); ?></a>
                            <?php else : ?>
                                <?php echo esc_html($label); ?>
                            <?php endif; ?>
                        </span>
                        <?php if ($note !== '') : ?>
                            <span class="agency-ui-stepper__note"><?php echo esc_html($note); ?></span>
                        <?php endif; ?>
                    </span>
                </li>
            <?php endforeach; ?>
        </ol>
    <?php endif; ?>
</nav>
