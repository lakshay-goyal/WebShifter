<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestEngine;
final class PinterestPortableHandoffArchive
{
    public function createArchive(array $files): string
    {
        if (!$files || count($files) > 100) {
            throw new \InvalidArgumentException(
                "No bounded saved handoff available",
            );
        }
        $local = "";
        $central = "";
        $offset = 0;
        $total = 0;
        foreach ($files as $name => $content) {
            if (
                !is_string($name) ||
                !preg_match('/^[A-Za-z0-9_.\/-]{1,150}$/D', $name) ||
                str_starts_with($name, "/") ||
                array_intersect(explode("/", $name), ["..", "."]) ||
                !preg_match('/\.(json|md|csv|svg)$/iD', $name) ||
                !is_string($content)
            ) {
                throw new \InvalidArgumentException("Unsafe handoff filename");
            }
            $size = strlen($content);
            $total += $size;
            if ($total > 5000000) {
                throw new \InvalidArgumentException(
                    "Handoff exceeds export size limit",
                );
            }
            $crc = crc32($content);
            $length = strlen($name);
            $header = pack(
                "VvvvvvVVVvv",
                0x04034b50,
                20,
                0x800,
                0,
                0,
                33,
                $crc,
                $size,
                $size,
                $length,
                0,
            );
            $local .= $header . $name . $content;
            $central .=
                pack(
                    "VvvvvvvVVVvvvvvVV",
                    0x02014b50,
                    20,
                    20,
                    0x800,
                    0,
                    0,
                    33,
                    $crc,
                    $size,
                    $size,
                    $length,
                    0,
                    0,
                    0,
                    0,
                    0,
                    $offset,
                ) . $name;
            $offset += strlen($header) + $length + $size;
        }
        return $local .
            $central .
            pack(
                "VvvvvVVv",
                0x06054b50,
                0,
                0,
                count($files),
                count($files),
                strlen($central),
                $offset,
                0,
            );
    }
}
