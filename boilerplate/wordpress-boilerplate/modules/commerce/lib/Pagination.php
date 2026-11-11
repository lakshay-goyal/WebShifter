<?php
/** Numbered WooCommerce pagination, shared by catalogue views and APIs. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Pagination
{
    public static function size(mixed $value, int $fallback = 12): int
    {
        return max(1, min(100, is_numeric($value) && (int) $value > 0 ? (int) $value : $fallback));
    }

    public static function state(int $total, int $page = 1, int $size = 12): array
    {
        $total = max(0, $total); $page = max(1, $page); $size = self::size($size);
        $pages = (int) ceil($total / $size);
        return ['page' => $page, 'per_page' => $size, 'total' => $total, 'pages' => $pages,
            'from' => $total === 0 || $page > $pages ? 0 : ($page - 1) * $size + 1,
            'to' => $page > $pages ? 0 : min($total, $page * $size),
            'has_previous' => $page > 1, 'has_next' => $page < $pages];
    }
}
