<?php
/**
 * WordPress-free render smoke for the expressive primitives and srcset paths.
 *
 * Stubs the few WordPress functions the templates call, renders every case in
 * expressive-render-cases.json and asserts markup fragments (a11y attributes,
 * srcset, LCP priority, escaping). Run without a WordPress install:
 *
 *   docker run --rm -v "$PWD/modules/components":/components:ro php:8.3-cli \
 *     php /components/tests/expressive-render-smoke.php
 *
 * The full WordPress smoke remains render-smoke.php (bun run components:smoke).
 */
// CLI only: this file defines ABSPATH itself and is copied into mu-plugins with the
// module, so refuse any web request before anything else runs.
if (PHP_SAPI !== 'cli') {
    exit(1);
}
define('ABSPATH', '/tmp/');
define('AGENCY_COMPONENTS_URL', 'https://example.test/components');
$GLOBALS['uid'] = 0;
function esc_attr($v) { return htmlspecialchars((string) $v, ENT_QUOTES); }
function esc_html($v) { return htmlspecialchars((string) $v, ENT_QUOTES); }
function esc_url($v) { $v = (string) $v; return preg_match('#^(https?:|/)#', $v) ? htmlspecialchars($v, ENT_QUOTES) : ''; }
function esc_attr__($v) { return esc_attr($v); }
function __($v) { return $v; }
function wp_kses_post($v) { return (string) $v; }
function wp_kses($v) { return (string) $v; }
function sanitize_html_class($v) { return preg_replace('/[^A-Za-z0-9_-]/', '', (string) $v); }
function wp_unique_id($p = '') { return $p . (++$GLOBALS['uid']); }
function wp_style_is() { return false; }
function wp_strip_all_tags($v) { return strip_tags((string) $v); }
function wp_get_attachment_image($id, $size, $icon = false, $attr = []) {
    $out = '<img src="https://example.test/a' . (int) $id . '-1024.jpg" srcset="https://example.test/a' . (int) $id . '-300.jpg 300w, https://example.test/a' . (int) $id . '-1024.jpg 1024w"';
    foreach ($attr as $k => $v) { $out .= ' ' . $k . '="' . esc_attr($v) . '"'; }
    return $out . '>';
}
$base = $argv[1] ?? dirname(__DIR__);
foreach (['Support', 'Icons', 'Settings', 'Registry', 'Assets', 'Renderer'] as $class) {
    require_once $base . '/src/' . $class . '.php';
}
use Agency\Modules\Components\Renderer;
$cases = json_decode(file_get_contents($argv[2] ?? __DIR__ . '/expressive-render-cases.json'), true);
$fail = 0;
foreach ($cases as $case) {
    $html = Renderer::render($case['id'], $case['args'] ?? []);
    foreach ($case['contains'] ?? [] as $needle) {
        if (strpos($html, $needle) === false) { $fail++; echo "FAIL {$case['id']}: missing " . $needle . "\n"; }
    }
    foreach ($case['absent'] ?? [] as $needle) {
        if (strpos($html, $needle) !== false) { $fail++; echo "FAIL {$case['id']}: unexpected " . $needle . "\n"; }
    }
    if (!empty($case['print'])) { echo $html, "\n"; }
}
echo $fail === 0 ? "all render cases passed\n" : "$fail failures\n";
exit($fail === 0 ? 0 : 1);
