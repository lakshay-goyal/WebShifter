<?php if (!defined('ABSPATH')) { exit; } ?>
<div class="storefront-container storefront-section"><h1>Design system</h1><p>Shared WordPress components, layouts and patterns. Commerce examples below are sample content; use the sections gallery for live catalogue adapters.</p><nav class="storefront-gallery-nav" aria-label="Component index"><?php foreach (\Agency\Modules\Components\Registry::all() as $id => $manifest) : ?><a href="#component-<?php echo esc_attr($id); ?>"><?php echo esc_html($manifest['title']); ?></a><?php endforeach; ?></nav>
<?php foreach (\Agency\Modules\Components\Registry::all() as $id => $manifest) {
 echo '<section id="component-' . esc_attr($id) . '" class="storefront-gallery-example"><h2>' . esc_html($manifest['title']) . '</h2><code>agency-ui/' . esc_html($id) . '</code>';
 echo agency_component($id, $manifest['examples'][0] ?? []);
 echo '</section>';
} ?></div>
