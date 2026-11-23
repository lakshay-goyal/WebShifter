<?php
/**
 * Register one dynamic Gutenberg block per component manifest.
 *
 * The block list is derived from the registry, so adding a component folder is
 * enough to add an editor block. No build step and no per-block JS file.
 */

declare(strict_types=1);

namespace Agency\Modules\Components;

if (!defined('ABSPATH')) {
    exit;
}

final class Blocks
{
    public static function boot(): void
    {
        add_filter('block_categories_all', [self::class, 'category'], 20);
        add_action('init', [self::class, 'register'], 20);
    }

    /**
     * @param array<int, array<string, mixed>> $categories
     * @return array<int, array<string, mixed>>
     */
    public static function category(array $categories): array
    {
        if (!Settings::blocksEnabled()) {
            return $categories;
        }

        $slug = Settings::category();
        foreach ($categories as $category) {
            if (isset($category['slug']) && $category['slug'] === $slug) {
                return $categories;
            }
        }

        $categories[] = [
            'slug' => $slug,
            'title' => __('Agency UI Components', 'agency-components'),
            'icon' => 'layout',
        ];

        return $categories;
    }

    public static function register(): void
    {
        if (!Settings::blocksEnabled() || !function_exists('register_block_type')) {
            return;
        }

        $category = Settings::category();
        $styleEnabled = (bool) Settings::get('load_styles', true);
        $styleMode = (string) Settings::get('load_mode', 'per-component');

        foreach (Registry::all() as $id => $manifest) {
            $blockName = 'agency-ui/' . $id;
            if (\WP_Block_Type_Registry::get_instance()->is_registered($blockName)) {
                continue;
            }

            $args = [
                'api_version' => 3,
                'title' => (string) $manifest['title'],
                'category' => $category,
                'icon' => (string) $manifest['icon'],
                'description' => (string) $manifest['description'],
                'keywords' => array_values((array) $manifest['keywords']),
                'textdomain' => 'agency-components',
                'attributes' => Registry::attributes($manifest),
                'supports' => Registry::supports($manifest),
                'render_callback' => static function (array $attributes = []) use ($id): string {
                    Assets::enqueueComponent($id);

                    return Renderer::render($id, $attributes, ['block' => true]);
                },
                'editor_script_handles' => ['agency-ui-editor'],
            ];

            if ($styleEnabled && $styleMode === 'per-component' && wp_style_is('agency-ui-' . $id, 'registered')) {
                $args['style_handles'] = ['agency-ui-' . $id];
            }

            $example = self::example($manifest);
            if ($example !== []) {
                $args['example'] = ['attributes' => $example];
            }

            \register_block_type($blockName, $args);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private static function example(array $manifest): array
    {
        $example = $manifest['examples'][0] ?? [];
        if (!is_array($example)) {
            return [];
        }

        return array_replace(Registry::defaults($manifest), $example);
    }
}
