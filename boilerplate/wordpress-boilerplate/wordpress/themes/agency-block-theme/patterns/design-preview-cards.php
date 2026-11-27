<?php
/**
 * Title: Design preview — Product cards (sample data)
 * Slug: agency-block-theme/design-preview-cards
 * Categories: design-preview
 * Inserter: no
 * Viewport Width: 1400
 * Description: Design-approval composition rendered with real theme tokens/blocks and SAMPLE content. See inc/design-preview.php.
 */
if (!defined('ABSPATH')) { exit; }
?>
<!-- wp:paragraph {"className":"design-preview-label","fontSize":"small"} -->
<p class="design-preview-label has-small-font-size">Product cards — live WooCommerce products through the real card treatment, followed by static SAMPLE cards.</p>
<!-- /wp:paragraph -->

<!-- wp:agency-storefront/product-grid {"title":"Sample products","limit":4,"columns":4,"orderby":"date"} /-->

<!-- wp:columns {"className":"signature-card-treatment"} -->
<div class="wp-block-columns signature-card-treatment"><!-- wp:column {"className":"design-preview-card"} -->
<div class="wp-block-column design-preview-card"><!-- wp:heading {"level":3,"fontSize":"medium"} -->
<h3 class="wp-block-heading has-medium-font-size">Sample product 1</h3>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Sample price 120.00</p>
<!-- /wp:paragraph --></div>
<!-- /wp:column -->

<!-- wp:column {"className":"design-preview-card"} -->
<div class="wp-block-column design-preview-card"><!-- wp:heading {"level":3,"fontSize":"medium"} -->
<h3 class="wp-block-heading has-medium-font-size">Sample product 2</h3>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Sample price 89.00 (sale)</p>
<!-- /wp:paragraph --></div>
<!-- /wp:column -->

<!-- wp:column {"className":"design-preview-card is-unavailable"} -->
<div class="wp-block-column design-preview-card is-unavailable"><!-- wp:heading {"level":3,"fontSize":"medium"} -->
<h3 class="wp-block-heading has-medium-font-size">Sample product 3</h3>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Sample — sold out</p>
<!-- /wp:paragraph --></div>
<!-- /wp:column --></div>
<!-- /wp:columns -->
