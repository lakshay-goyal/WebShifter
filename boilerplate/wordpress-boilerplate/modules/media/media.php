<?php
/**
 * Media Pipeline block.
 *
 * Owns image quality, large-image scaling, custom sizes, generated-size policy,
 * featured-image alt-text advisories and opt-in WebP output.
 */

declare(strict_types=1);

namespace Agency\Modules\Media;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    public function boot(): void
    {
        if (!(bool) agency_config('media', 'enabled', true)) {
            return;
        }

        add_filter('jpeg_quality', [$this, 'jpegQuality']);
        add_filter('wp_editor_set_quality', [$this, 'editorQuality'], 10, 2);

        $threshold = max(0, (int) agency_config('media', 'big_image_threshold', 2560));
        if ((bool) agency_config('media', 'disable_scaling', false) || $threshold === 0) {
            add_filter('big_image_size_threshold', '__return_false');
        } else {
            add_filter('big_image_size_threshold', [$this, 'bigImageThreshold']);
        }

        add_action('after_setup_theme', [$this, 'registerImageSizes'], 20);

        if ((bool) agency_config('media', 'disable_generated_sizes', false)) {
            add_filter('intermediate_image_sizes_advanced', [$this, 'removeIntermediateSizes'], 10, 2);
        }

        if ((bool) agency_config('media', 'enforce_alt_text', false)) {
            add_action('admin_notices', [$this, 'altTextNotice']);
        }

        if ((bool) agency_config('media', 'convert_webp', false)) {
            add_filter('image_editor_output_format', [$this, 'webpOutputFormat'], 10, 3);
        }
    }

    public function jpegQuality(mixed $quality): int
    {
        return $this->quality();
    }

    public function editorQuality(mixed $quality, string $mimeType = ''): int
    {
        if ($mimeType === 'image/jpeg' || $mimeType === 'image/webp') {
            return $this->quality();
        }

        return is_numeric($quality) ? (int) $quality : 82;
    }

    private function quality(): int
    {
        return max(40, min(100, (int) agency_config('media', 'jpeg_quality', 82)));
    }

    public function bigImageThreshold(mixed $threshold = null): int
    {
        return max(1, (int) agency_config('media', 'big_image_threshold', 2560));
    }

    public function registerImageSizes(): void
    {
        $sizes = agency_config('media', 'image_sizes', []);
        if (!is_array($sizes)) {
            return;
        }

        foreach ($sizes as $size) {
            if (!is_array($size)) {
                continue;
            }

            $name = isset($size['name']) && is_string($size['name']) ? sanitize_key($size['name']) : '';
            $width = isset($size['width']) ? absint($size['width']) : 0;
            $height = isset($size['height']) ? absint($size['height']) : 0;
            if ($name === '' || $width === 0 || $height === 0) {
                continue;
            }

            $crop = isset($size['crop']) ? (bool) rest_sanitize_boolean($size['crop']) : false;
            add_image_size($name, $width, $height, $crop);
        }
    }

    /**
     * @param array<string, mixed> $sizes
     * @param array<string, mixed> $metadata
     * @return array<string, mixed>
     */
    public function removeIntermediateSizes(array $sizes, array $metadata = []): array
    {
        return [];
    }

    public function altTextNotice(): void
    {
        if (!current_user_can('edit_posts')) {
            return;
        }

        $screen = function_exists('get_current_screen') ? get_current_screen() : null;
        if (!$screen || $screen->base !== 'post') {
            return;
        }

        $postId = isset($_GET['post']) ? absint($_GET['post']) : 0;
        if ($postId === 0) {
            $post = get_post();
            if ($post instanceof \WP_Post) {
                $postId = (int) $post->ID;
            }
        }
        if ($postId === 0 || !current_user_can('edit_post', $postId)) {
            return;
        }

        $thumbnailId = (int) get_post_thumbnail_id($postId);
        if ($thumbnailId <= 0) {
            return;
        }

        $alt = (string) get_post_meta($thumbnailId, '_wp_attachment_image_alt', true);
        if (trim($alt) !== '') {
            return;
        }

        printf(
            '<div class="notice notice-warning"><p>%s</p></div>',
            esc_html__(
                'The featured image is missing alternative text. Add it in the Media Library to improve accessibility.',
                'agency-media'
            )
        );
    }

    /**
     * @param array<string, string> $formats
     * @return array<string, string>
     */
    public function webpOutputFormat(array $formats, string $filename = '', string $mimeType = ''): array
    {
        if (!function_exists('wp_image_editor_supports')) {
            return $formats;
        }
        if (!wp_image_editor_supports(['mime_type' => 'image/webp'])) {
            return $formats;
        }
        if ($mimeType === 'image/jpeg' || $mimeType === 'image/png') {
            $formats[$mimeType] = 'image/webp';
        }

        return $formats;
    }
}

(new Plugin())->boot();
