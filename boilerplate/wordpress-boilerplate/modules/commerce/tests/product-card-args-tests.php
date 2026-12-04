<?php

declare(strict_types=1);
// Product card adapter: hover image from the gallery and eager override.
// Run: php modules/commerce/tests/product-card-args-tests.php

namespace {
    define('ABSPATH', '/fixture/');
    function __($text, $domain = '') { return $text; }
    function _n($single, $plural, $count, $domain = '') { return $count === 1 ? $single : $plural; }
    function number_format_i18n($number) { return (string) $number; }
}

namespace Agency\Modules\Commerce {
    final class Settings
    {
        public static function string(string $key, string $default = ''): string { return $default; }
        public static function bool(string $key, bool $default = false): bool { return $default; }
    }
    final class Wishlist { public static function has(int $id): bool { return false; } }
    final class Money { public static function raw(float $value): string { return number_format($value, 2, '.', ''); } }
}

namespace {
    require dirname(__DIR__) . '/lib/Templates.php';
    use Agency\Modules\Commerce\Templates;

    $failures = 0;
    $check = static function (bool $condition, string $message) use (&$failures): void {
        if (!$condition) { $failures++; fwrite(STDERR, "FAIL: {$message}\n"); }
    };
    $product = ['id' => 7, 'name' => 'Linen shirt', 'in_stock' => true, 'image' => ['id' => 11, 'src' => 'a.jpg'], 'gallery' => [['id' => 11], ['id' => 12], ['id' => 13]]];

    $args = Templates::productCardArgs($product);
    $check($args['hoverImageId'] === 12, 'Hover image is the first gallery image that differs from the featured image.');
    $check(Templates::productCardArgs(['id' => 8, 'name' => 'Solo', 'image' => ['id' => 5]] )['hoverImageId'] === 0, 'No gallery means no hover image.');
    $check(Templates::productCardArgs(['id' => 9, 'name' => 'Same', 'image' => ['id' => 5], 'gallery' => [['id' => 5]]])['hoverImageId'] === 0, 'A gallery that repeats the featured image adds no hover image.');
    $check(Templates::productCardArgs($product, ['hoverImageId' => 0])['hoverImageId'] === 0, 'Callers can switch the hover image off.');
    $check(Templates::productCardArgs($product, ['eager' => true])['eager'] === true, 'Collection pages can mark the first cards eager.');
    $check(!isset($args['eager']), 'Cards stay lazy unless the caller asks for eager loading.');
    $check(Templates::productCardArgs([]) === [], 'Empty product yields no card.');

    if ($failures > 0) { exit(1); }
    echo "product card args: all checks passed\n";
}
