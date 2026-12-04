<?php
/** Verify every declared option through the helper and serialized Gutenberg content. */
if (!defined('ABSPATH')) { exit(1); }

use Agency\Modules\Components\Registry;
use Agency\Modules\Components\Support;

$failures = [];
$count = 0;
set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) { return false; }
    throw new ErrorException($message, 0, $severity, $file, $line);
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
foreach (Registry::all() as $id => $manifest) {
    $base = $agencySmokeMedia($id, array_replace(Registry::defaults($manifest), $manifest['examples'][0] ?? []));
    $cases = ['default' => $base];
    foreach ($manifest['examples'] as $index => $example) {
        $cases['example-' . $index] = array_replace($base, $example);
    }
    foreach (array_merge($manifest['props'], $manifest['slots']) as $entry) {
        $name = $entry['name'];
        $values = $entry['values'] ?? ($entry['type'] === 'boolean' ? [true, false] : []);
        if (in_array($entry['type'], ['integer', 'number'], true)) {
            foreach (['min', 'max'] as $bound) {
                if (isset($entry[$bound])) { $values[] = $entry[$bound]; }
            }
        }
        foreach ($values as $index => $value) {
            $cases[$name . '-' . $index] = array_replace($base, [$name => $value]);
        }
    }
    foreach ($cases as $label => $args) {
        $count++;
        try {
            $helper = agency_component($id, $args);
            $block = do_blocks(serialize_block(['blockName' => 'agency-ui/' . $id, 'attrs' => $args, 'innerBlocks' => [], 'innerContent' => []]));
            foreach (['helper' => $helper, 'block' => $block] as $surface => $html) {
                $document = new DOMDocument();
                @$document->loadHTML('<?xml encoding="utf-8" ?>' . $html);
                $xpath = new DOMXPath($document);
                $root = $xpath->query('//*[contains(concat(" ", normalize-space(@class), " "), " agency-ui-' . $id . ' ")]')->item(0);
                if (!$root) { throw new RuntimeException($surface . ': missing component root'); }
                foreach ($manifest['props'] as $prop) {
                    $value = $args[$prop['name']];
                    if (is_array($value) || $value === '' || $value === false) { continue; }
                    $expected = $value === true ? 'true' : (string) $value;
                    if ($root->getAttribute('data-' . Support::kebab($prop['name'])) !== $expected) {
                        throw new RuntimeException($surface . ': lost parameter ' . $prop['name']);
                    }
                }
                if (stripos($html, '<script') !== false) { throw new RuntimeException($surface . ': unexpected script'); }
            }
        } catch (Throwable $error) {
            $failures[] = $id . '/' . $label . ': ' . $error->getMessage();
        }
    }
    // PHP callers get a safe fallback for invalid enum values; block schemas reject them.
    foreach ($manifest['props'] as $prop) {
        if (empty($prop['values'])) { continue; }
        try {
            $html = agency_component($id, array_replace($base, [$prop['name'] => '__invalid__']));
            if (str_contains($html, '__invalid__')) { throw new RuntimeException('invalid enum escaped normalization'); }
        } catch (Throwable $error) { $failures[] = $id . '/' . $prop['name'] . ': ' . $error->getMessage(); }
    }
}

try {
    $group = agency_component('button-group', [
        'variant' => 'attached', 'size' => 'lg', 'disabled' => true,
        'buttons' => [['label' => 'Action'], ['label' => 'Destination', 'url' => '/shop/']],
    ]);
    $document = new DOMDocument();
    @$document->loadHTML($group);
    $xpath = new DOMXPath($document);
    if ($xpath->query('//button[@disabled and @data-size="lg"]')->length !== 1
        || $xpath->query('//a[@aria-disabled="true" and @tabindex="-1" and @data-size="lg"]')->length !== 1) {
        throw new RuntimeException('button-group must pass size and disabled state to nested buttons and links');
    }
    $table = agency_component('pricing-comparison', ['variant' => 'table', 'plans' => [['title' => 'Supplied plan', 'price' => '20', 'features' => ['Supplied feature']]]]);
    @$document->loadHTML($table);
    $xpath = new DOMXPath($document);
    if ($xpath->query('//table/caption')->length !== 1 || $xpath->query('//th[@scope="col"]')->length !== 4
        || $xpath->query('//th[@scope="row"]')->length !== 1 || !str_contains($table, 'Supplied feature')) {
        throw new RuntimeException('pricing table must expose accessible headers and supplied plan content');
    }
    if (agency_component('pricing-comparison', ['variant' => 'table', 'plans' => []]) !== '') {
        throw new RuntimeException('pricing table must not invent empty plans');
    }
} catch (Throwable $error) { $failures[] = $error->getMessage(); }
restore_error_handler();
if ($failures) {
    foreach ($failures as $failure) { echo 'FAIL ' . $failure . "\n"; }
    WP_CLI::halt(1);
}
echo count(Registry::all()) . ' components: ' . $count . " parameter/example cases passed through PHP and serialized Gutenberg blocks. Invalid enums fell back safely.\n";
