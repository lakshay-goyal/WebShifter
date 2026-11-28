<?php

declare(strict_types=1);
// Minimal WordPress boundary doubles for the Agency Agents foundation tests. No WordPress, database or network.

if (!defined('ABSPATH')) {
    define('ABSPATH', sys_get_temp_dir() . '/agency-agents-tests-' . getmypid() . '/public/');
}
$GLOBALS['options'] = $GLOBALS['options'] ?? [];
$GLOBALS['transients'] = [];
$GLOBALS['agency_settings'] = [];
$GLOBALS['tz'] = 'UTC';
$GLOBALS['logged'] = [];

function __($text, $domain = null) { return $text; }
function esc_html__($text, $domain = null) { return $text; }
function home_url($path = '') { return 'https://shop.example.test' . $path; }
function get_bloginfo($key = '') { return 'Example Shop'; }
function wp_json_encode($value, $flags = 0, $depth = 512) { return json_encode($value, $flags, $depth); }
function get_option($key, $default = false) { return array_key_exists($key, $GLOBALS['options']) ? $GLOBALS['options'][$key] : $default; }
function update_option($key, $value, $autoload = null) { $GLOBALS['options'][$key] = $value; return true; }
function add_option($key, $value, $deprecated = '', $autoload = null)
{
    if (array_key_exists($key, $GLOBALS['options'])) {
        return false;
    }
    $GLOBALS['options'][$key] = $value;
    return true;
}
function delete_option($key) { unset($GLOBALS['options'][$key]); return true; }
function get_transient($key) { return $GLOBALS['transients'][$key] ?? false; }
function set_transient($key, $value, $ttl = 0) { $GLOBALS['transients'][$key] = $value; return true; }
function delete_transient($key) { unset($GLOBALS['transients'][$key]); return true; }
function apply_filters($hook, $value, ...$args) { return $value; }
function do_action($hook, ...$args) {}
function add_action(...$args) { return true; }
function add_filter(...$args) { return true; }
function wp_timezone() { return new DateTimeZone($GLOBALS['tz']); }
function wp_timezone_string() { return $GLOBALS['tz']; }
function is_email($email) { return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : false; }
function agency_setting($module, $key, $default = null) { return $GLOBALS['agency_settings'][$module][$key] ?? $default; }
function agency_config($module, $key, $default = null) { return agency_setting($module, $key, $default); }
function agency_log(...$args) { $GLOBALS['logged'][] = $args; }

$GLOBALS['__agents_passed'] = 0;
$GLOBALS['__agents_failed'] = 0;
function check(bool $ok, string $what): void
{
    if ($ok) {
        $GLOBALS['__agents_passed']++;
        return;
    }
    $GLOBALS['__agents_failed']++;
    fwrite(STDERR, "FAIL: $what\n");
}

function expect_throws(callable $fn, string $class, string $what): ?Throwable
{
    try {
        $fn();
    } catch (Throwable $error) {
        check($error instanceof $class, "$what (got " . get_class($error) . ': ' . $error->getMessage() . ')');
        return $error;
    }
    check(false, "$what (nothing thrown)");
    return null;
}

function rm_tree(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $item) {
        $item->isDir() ? rmdir($item->getPathname()) : unlink($item->getPathname());
    }
    rmdir($dir);
}
