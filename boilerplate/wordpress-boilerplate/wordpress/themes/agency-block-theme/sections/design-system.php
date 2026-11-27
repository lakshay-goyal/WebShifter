<?php
if (!defined('ABSPATH')) { exit; }
$components = \Agency\Modules\Components\Registry::all();
$presets = \Agency\Modules\Components\Settings::presets();
// Gallery controls are read-only preview scopes, never saved client settings.
$choice = static function (string $key, array $allowed, string $default): string {
    $value = isset($_GET[$key]) && is_string($_GET[$key]) ? sanitize_key(wp_unslash($_GET[$key])) : $default;
    return in_array($value, $allowed, true) ? $value : $default;
};
$selected = $choice('ui_component', array_merge(['all'], array_keys($components)), 'all');
$theme = $choice('ui_theme', array_merge(['inherit'], array_keys($presets['themes'] ?? [])), 'inherit');
$density = $choice('ui_density', array_keys($presets['densities'] ?? []), 'comfortable');
?>
<div class="storefront-container storefront-section">
<h1>Design system</h1>
<p>Shared WordPress components, layouts and patterns. Choose a brand scope and compare the available layouts. Commerce examples are sample content; use the sections gallery for live catalogue adapters.</p>
<form method="get" class="storefront-gallery-controls">
    <label>Component <select name="ui_component"><option value="all">All components</option><?php foreach ($components as $id => $manifest) : ?><option value="<?php echo esc_attr($id); ?>" <?php selected($selected, $id); ?>><?php echo esc_html($manifest['title']); ?></option><?php endforeach; ?></select></label>
    <label>Theme <select name="ui_theme"><?php foreach (array_merge(['inherit'], array_keys($presets['themes'] ?? [])) as $value) : ?><option <?php selected($theme, $value); ?>><?php echo esc_html($value); ?></option><?php endforeach; ?></select></label>
    <label>Density <select name="ui_density"><?php foreach (array_keys($presets['densities'] ?? []) as $value) : ?><option <?php selected($density, $value); ?>><?php echo esc_html($value); ?></option><?php endforeach; ?></select></label>
    <button type="submit">Preview</button>
</form>
<nav class="storefront-gallery-nav" aria-label="Component index"><?php foreach ($components as $id => $manifest) : if ($selected !== 'all' && $selected !== $id) continue; ?><a href="#component-<?php echo esc_attr($id); ?>"><?php echo esc_html($manifest['title']); ?></a><?php endforeach; ?></nav>
<div class="storefront-gallery-scope" data-agency-ui-theme="<?php echo esc_attr($theme); ?>" data-agency-ui-density="<?php echo esc_attr($density); ?>">
<?php foreach ($components as $id => $manifest) {
    if ($selected !== 'all' && $selected !== $id) { continue; }
    $example = $manifest['examples'][0] ?? [];
    // Use actual local media only for otherwise empty media-gallery previews.
    if ($id === 'media-gallery' && empty($example['images'])) {
        $example['images'] = [];
        foreach (get_posts(['post_type' => 'attachment', 'post_mime_type' => 'image', 'posts_per_page' => 3, 'post_status' => 'inherit']) as $attachment) {
            // The ID lets media-gallery render wp_get_attachment_image() with srcset; src is the fallback.
            $src = wp_get_attachment_image_url($attachment->ID, 'large');
            if ($src) { $example['images'][] = ['id' => (int) $attachment->ID, 'src' => $src, 'alt' => get_post_meta($attachment->ID, '_wp_attachment_image_alt', true)]; }
        }
    }
    $axis = null;
    foreach (['variant', 'layout', 'mode'] as $name) {
        foreach ($manifest['props'] as $prop) {
            if ($prop['name'] === $name && !empty($prop['values'])) { $axis = $prop; break 2; }
        }
    }
    echo '<section id="component-' . esc_attr($id) . '" class="storefront-gallery-example"><h2>' . esc_html($manifest['title']) . '</h2><code>agency-ui/' . esc_html($id) . '</code>';
    echo '<div class="storefront-gallery-variants">';
    foreach ($axis['values'] ?? [null] as $value) {
        $args = $example;
        if ($axis) { $args[$axis['name']] = $value; }
        echo '<div class="storefront-gallery-variant">';
        if ($axis) { echo '<h3><code>' . esc_html($axis['name'] . '="' . $value . '"') . '</code></h3>'; }
        echo agency_component($id, $args);
        echo '</div>';
    }
    echo '</div><details><summary>Available parameters</summary><ul>';
    foreach ($manifest['props'] as $prop) {
        $options = isset($prop['values']) ? implode(', ', $prop['values']) : ($prop['type'] === 'boolean' ? 'true, false' : $prop['type']);
        echo '<li><code>' . esc_html($prop['name']) . '</code>: ' . esc_html($options) . '</li>';
    }
    echo '</ul></details></section>';
} ?>
</div></div>
