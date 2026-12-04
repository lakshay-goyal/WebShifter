<?php
/**
 * Render every component through do_blocks() in one WordPress request.
 *
 * Run after sync:
 *
 *   docker exec wordpress-wordpress-1 wp eval-file \
 *     /var/www/html/web/app/mu-plugins/agency/modules/components/tests/gallery-smoke.php \
 *     --path=/var/www/html/web/wp --allow-root
 */

if (!defined('ABSPATH')) {
    exit(1);
}

$components = \Agency\Modules\Components\Registry::all();
$blocks = [];
$expected = [];

// Media-led components render nothing on the front end without real media (layered-media has no
// product layer and no placeholder outside the editor), so the smokes give them the bundled sample.
$agencySmokeMedia = static function (string $id, array $args): array {
    if ($id === 'layered-media' && (int) ($args['productId'] ?? 0) <= 0 && trim((string) ($args['productSrc'] ?? '')) === '' && defined('AGENCY_COMPONENTS_URL')) {
        $args['productSrc'] = rtrim(AGENCY_COMPONENTS_URL, '/') . '/assets/product-placeholder.svg';
        $args['productAlt'] = $args['productAlt'] ?? 'Sample product';
    }
    return $args;
};
foreach ($components as $id => $manifest) {
    $defaults = \Agency\Modules\Components\Registry::defaults($manifest);
    $example = isset($manifest['examples'][0]) && is_array($manifest['examples'][0]) ? $manifest['examples'][0] : [];
    $attrs = $agencySmokeMedia($id, array_replace($defaults, $example));

    $blocks[] = [
        'blockName' => 'agency-ui/' . $id,
        'attrs' => $attrs,
        'innerBlocks' => [],
        'innerContent' => [],
    ];
    $expected[$id] = 'agency-ui-' . $id;
}

$content = serialize_blocks($blocks);
$blocksBefore = count($blocks);

do_action('wp_enqueue_scripts');

set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) {
        return false;
    }
    throw new \ErrorException($message, 0, $severity, $file, $line);
});

try {
    $html = do_blocks($content);
} catch (\Throwable $exception) {
    restore_error_handler();
    echo 'FAILED: ' . $exception->getMessage() . "\n";
    if (class_exists('WP_CLI')) {
        \WP_CLI::halt(1);
    }
    exit(1);
}

restore_error_handler();

$failures = [];
foreach ($expected as $id => $class) {
    if (!str_contains($html, $class)) {
        $failures[] = sprintf('%s: missing %s in combined output', $id, $class);
    }
}

$queue = wp_styles()->queue;
if (!in_array('agency-ui-base', $queue, true)) {
    $failures[] = 'agency-ui-base is not enqueued';
}

preg_match_all('/\sid="([^"]+)"/', $html, $idMatches);
$duplicateIds = array_filter(array_count_values($idMatches[1] ?? []), static fn (int $count): bool => $count > 1);
foreach (array_keys($duplicateIds) as $duplicateId) {
    $failures[] = sprintf('duplicate id "%s" in combined output', (string) $duplicateId);
}

$css = \Agency\Modules\Components\Settings::css();
foreach (['--agency-ui-color-action', 'data-agency-ui-density', 'data-agency-ui-theme'] as $needle) {
    if (!str_contains($css, $needle)) {
        $failures[] = sprintf('settings CSS is missing %s', $needle);
    }
}

echo sprintf("%d blocks rendered (%d bytes).\n", count($blocks), strlen($html));

if ($failures !== []) {
    echo "FAILURES\n";
    foreach ($failures as $failure) {
        echo ' - ' . $failure . "\n";
    }
    if (class_exists('WP_CLI')) {
        \WP_CLI::halt(1);
    }
    exit(1);
}

echo "Combined gallery render passed.\n";
