<?php
/**
 * Title: Product page — room scene
 * Slug: agency-block-theme/product-room-scene
 * Categories: agency-commerce
 * Keywords: product, room scene, lifestyle, in context, cover
 * Block Types: core/cover
 * Viewport Width: 1280
 * Description: Full-width lifestyle image of the product in use (Shopify product-layout room-scene). Replace the placeholder with an approved photo and real alt text.
 */
if (!defined('ABSPATH')) { exit; }
$image = esc_url(get_theme_file_uri('/assets/hero-atelier.svg'));
?>
<!-- wp:group {"className":"storefront-room-scene","align":"wide","layout":{"type":"default"}} -->
<div class="wp-block-group alignwide storefront-room-scene"><!-- wp:cover {"url":"<?php echo $image; ?>","dimRatio":40,"overlayColor":"contrast","minHeight":520,"contentPosition":"bottom left"} -->
<div class="wp-block-cover has-custom-content-position is-position-bottom-left" style="min-height:520px"><img class="wp-block-cover__image-background" alt="" src="<?php echo $image; ?>" data-object-fit="cover"/><span aria-hidden="true" class="wp-block-cover__background has-contrast-background-color has-background-dim-40 has-background-dim"></span><div class="wp-block-cover__inner-container"><!-- wp:heading {"textColor":"base"} -->
<h2 class="wp-block-heading has-base-color has-text-color">See it at home</h2>
<!-- /wp:heading -->

<!-- wp:paragraph {"textColor":"base"} -->
<p class="has-base-color has-text-color">Show the product in a real room so shoppers can judge scale, colour and finish.</p>
<!-- /wp:paragraph --></div></div>
<!-- /wp:cover --></div>
<!-- /wp:group -->
