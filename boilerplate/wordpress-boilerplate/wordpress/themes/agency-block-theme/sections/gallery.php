<?php if (!defined('ABSPATH')) { exit; } ?>
<div class="storefront-container storefront-section"><h1>Storefront sections</h1><p>Reusable sections connected to the WooCommerce catalogue. Configure content in the block editor or call <code>agency_storefront_render()</code>.</p><nav class="storefront-gallery-nav" aria-label="Section index"><?php foreach (agency_storefront_sections() as $key => $title) : if (in_array($key, ['home','header','footer','gallery','design-system'], true)) continue; ?><a href="#section-<?php echo esc_attr($key); ?>"><?php echo esc_html($title); ?></a><?php endforeach; ?></nav>
<?php
$products = \Agency\Modules\Commerce\ProductRepository::query(['per_page' => 1]);
$id = $products['items'][0]['id'] ?? 0;
foreach (agency_storefront_sections() as $key => $title) {
 if (in_array($key, ['home','header','footer','gallery','design-system','catalog'], true)) continue;
 echo '<section class="storefront-gallery-example" id="section-' . esc_attr($key) . '"><h2>' . esc_html($title) . '</h2><code>agency-storefront/' . esc_html($key) . '</code>';
 $html = agency_storefront_render($key, ['productId' => $id, 'limit' => 4]);
 echo $html !== '' ? $html : '<p>This section appears when its store data or provider is configured.</p>';
 echo '</section>';
}
?></div>
