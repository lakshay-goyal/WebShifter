<?php
/**
 * Agency Gutenberg Blocks.
 *
 * Registers build-free dynamic blocks from block.json. Rendering happens in PHP;
 * the editor scripts use only wp.* globals and index.asset.php dependencies.
 */

declare(strict_types=1);

namespace Agency\Modules\Blocks;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const BLOCKS = ['hero', 'feature-grid', 'cta'];

    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('blocks', 'enabled', true)) {
            return;
        }

        add_action('init', [$this, 'loadTextdomain'], 1);
        add_action('init', [$this, 'registerBlocks']);
        add_filter('block_categories_all', [$this, 'registerCategory']);
    }

    public function loadTextdomain(): void
    {
        load_muplugin_textdomain('agency-blocks', dirname(plugin_basename(__FILE__)) . '/languages');
    }

    /**
     * @param array<int, array<string, mixed>> $categories
     * @return array<int, array<string, mixed>>
     */
    public function registerCategory(array $categories): array
    {
        $slug = $this->category();

        foreach ($categories as $category) {
            if (isset($category['slug']) && $category['slug'] === $slug) {
                return $categories;
            }
        }

        array_unshift($categories, [
            'slug' => $slug,
            'title' => __('Agency Blocks', 'agency-blocks'),
            'icon' => 'layout',
        ]);

        return $categories;
    }

    public function registerBlocks(): void
    {
        if (!function_exists('register_block_type')) {
            return;
        }

        $category = $this->category();
        $loadStyles = (bool) agency_config('blocks', 'load_styles', true);

        foreach (self::BLOCKS as $name) {
            $directory = __DIR__ . '/blocks/' . $name;
            if (!is_dir($directory) || !is_file($directory . '/block.json')) {
                continue;
            }

            $args = ['category' => $category];
            if (!$loadStyles) {
                $args['style'] = false;
            }

            register_block_type($directory, $args);
        }
    }

    private function category(): string
    {
        $category = sanitize_key((string) agency_config('blocks', 'category', 'agency'));

        return $category !== '' ? $category : 'agency';
    }
}

Plugin::instance()->boot();
