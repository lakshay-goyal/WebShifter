<?php
/** Pure regression: the theme preloads only the woff2 files of the fonts the global styles use. */
define('ABSPATH', '/fixture/');
$theme = dirname(__DIR__, 2) . '/wordpress/themes/agency-block-theme';
$themeJson = json_decode((string) file_get_contents($theme . '/theme.json'), true);
$styles = [];
function add_action(...$args) {}
function get_theme_file_path($relative) { return $GLOBALS['theme'] . '/' . $relative; }
function wp_get_global_settings($path) { return ['theme' => $GLOBALS['themeJson']['settings']['typography']['fontFamilies']]; }
function wp_get_global_styles($path) {
    $value = $GLOBALS['styles'];
    foreach ($path as $key) { if (!is_array($value) || !array_key_exists($key, $value)) return null; $value = $value[$key]; }
    return $value;
}
require $theme . '/inc/expressive.php';
$check = static function ($condition, $message) { if (!$condition) throw new RuntimeException($message); };
$font = static fn (string $id, string $file) => "assets/fonts/{$id}/{$file}.woff2";

$styles = $themeJson['styles'];
$check(agency_theme_preload_fonts() === [$font('inter', 'inter-variable')], 'Default styles preload Inter once.');

$styles = ['typography' => ['fontFamily' => 'var:preset|font-family|dm-sans'], 'elements' => ['heading' => ['typography' => ['fontFamily' => 'var(--wp--preset--font-family--dm-serif-display)']]]];
$check(agency_theme_preload_fonts() === [$font('dm-serif-display', 'dm-serif-display-400'), $font('dm-sans', 'dm-sans-variable')], 'A merchant pairing preloads the heading font, then the body font.');

$styles = ['typography' => ['fontFamily' => "'Fraunces', Georgia, serif"], 'elements' => ['button' => ['typography' => ['fontFamily' => 'var:preset|font-family|missing']]]];
$check(agency_theme_preload_fonts() === [$font('fraunces', 'fraunces-variable')], 'Raw stacks resolve by family name; unknown slugs are skipped.');

$styles = ['typography' => ['fontFamily' => 'Georgia, serif']];
$check(agency_theme_preload_fonts() === [], 'System stacks preload nothing.');

$styles = [];
$check(agency_theme_preload_fonts() === [$font('inter', 'inter-variable')], 'Unreadable styles fall back to the display and body slugs.');

$check(agency_theme_regular_font_file([['fontWeight' => '700', 'src' => ['file:./' . $font('anton', 'anton-400')]], ['fontWeight' => '100 900', 'src' => ['file:./' . $font('inter', 'inter-variable')]]]) === $font('inter', 'inter-variable'), 'The face covering weight 400 wins.');
$check(agency_theme_regular_font_file([['src' => ['file:./../secret.woff2']], ['src' => ['https://fonts.example.com/x.woff2']]]) === null, 'Remote or escaping sources are never preloaded.');

$declared = array_column($themeJson['settings']['typography']['fontFamilies'], 'slug');
$registry = array_column(json_decode((string) file_get_contents($theme . '/assets/fonts/fonts.json'), true)['fonts'], 'id');
$check(array_slice($declared, 0, 3) === ['body', 'display', 'mono'] && array_diff($registry, $declared) === [], 'theme.json offers every registry font after body, display and mono.');
echo "font-preload: ok\n";
