<?php
/**
 * WordPress smoke test for the Agency UI component package.
 *
 * Run after `bun run agency sync`:
 *
 *   docker exec wordpress-wordpress-1 wp eval-file \
 *     /var/www/html/web/app/mu-plugins/agency/modules/components/tests/render-smoke.php \
 *     --path=/var/www/html/web/wp --allow-root
 *
 * The file is copied with the module, so the path above works in the container.
 */

if (!defined('ABSPATH')) {
    exit(1);
}

$components = \Agency\Modules\Components\Registry::all();
$failures = [];
$warnings = [];

set_error_handler(static function (int $severity, string $message, string $file, int $line) use (&$warnings): bool {
    if (!(error_reporting() & $severity)) {
        return false;
    }
    $warnings[] = sprintf('%s in %s:%d', $message, $file, $line);

    return true;
});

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
    $args = $agencySmokeMedia($id, array_replace($defaults, $example));

    $warnings = [];
    try {
        $html = agency_component($id, $args);
    } catch (\Throwable $exception) {
        $failures[] = sprintf('%s: render threw %s', $id, $exception->getMessage());
        continue;
    }

    if (trim($html) === '') {
        $failures[] = sprintf('%s: render returned empty output', $id);
    }
    if ($html !== '' && !str_contains($html, 'agency-ui-' . $id)) {
        $failures[] = sprintf('%s: output is missing the root class', $id);
    }
    if (stripos($html, '<script') !== false) {
        $failures[] = sprintf('%s: output contains a script tag', $id);
    }
    if ($warnings !== []) {
        $failures[] = sprintf('%s: PHP warnings: %s', $id, implode(' | ', array_slice($warnings, 0, 3)));
    }

    $blockName = 'agency-ui/' . $id;
    if (!\WP_Block_Type_Registry::get_instance()->is_registered($blockName)) {
        $failures[] = sprintf('%s: block %s is not registered', $id, $blockName);
        continue;
    }

    $warnings = [];
    try {
        $blockHtml = render_block([
            'blockName' => $blockName,
            'attrs' => $args,
        ]);
    } catch (\Throwable $exception) {
        $failures[] = sprintf('%s: block render threw %s', $id, $exception->getMessage());
        continue;
    }

    if (trim($blockHtml) === '') {
        $failures[] = sprintf('%s: block render returned empty output', $id);
    }
    if ($warnings !== []) {
        $failures[] = sprintf('%s: block PHP warnings: %s', $id, implode(' | ', array_slice($warnings, 0, 3)));
    }

    echo sprintf("ok  %-20s %5d bytes (block %s)\n", $id, strlen($html), $blockName);
}

restore_error_handler();

echo sprintf("\n%d components checked.\n", count($components));

if ($failures !== []) {
    echo "\nFAILURES\n";
    foreach ($failures as $failure) {
        echo ' - ' . $failure . "\n";
    }
    if (class_exists('WP_CLI')) {
        \WP_CLI::halt(1);
    }
    exit(1);
}

echo "All component renders and blocks passed.\n";
