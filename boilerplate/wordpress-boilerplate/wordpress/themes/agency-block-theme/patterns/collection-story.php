<?php
/**
 * Title: Collection — story
 * Slug: agency-block-theme/collection-story
 * Categories: agency-commerce
 * Keywords: collection, category, story, editorial, about
 * Viewport Width: 1280
 * Description: Image and copy that tell the story behind a collection (Shopify collection-layout story). Replace the image, alt text, copy and link.
 */
if (!defined('ABSPATH')) { exit; }
?>
<!-- wp:group {"className":"storefront-container storefront-collection-story","layout":{"type":"default"}} -->
<div class="wp-block-group storefront-container storefront-collection-story"><!-- wp:columns {"verticalAlignment":"center"} -->
<div class="wp-block-columns are-vertically-aligned-center"><!-- wp:column {"verticalAlignment":"center"} -->
<div class="wp-block-column is-vertically-aligned-center"><!-- wp:image {"sizeSlug":"large"} -->
<figure class="wp-block-image size-large"><img src="<?php echo esc_url(get_theme_file_uri('/assets/work-4.svg')); ?>" alt="Replace with a described collection image"/></figure>
<!-- /wp:image --></div>
<!-- /wp:column -->

<!-- wp:column {"verticalAlignment":"center"} -->
<div class="wp-block-column is-vertically-aligned-center"><!-- wp:heading -->
<h2 class="wp-block-heading">The story behind the collection</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>Say who made it, what it is made from and why it exists. Use approved client copy only.</p>
<!-- /wp:paragraph -->

<!-- wp:buttons -->
<div class="wp-block-buttons"><!-- wp:button {"className":"is-style-outline"} -->
<div class="wp-block-button is-style-outline"><a class="wp-block-button__link wp-element-button" href="/about/">Read the story</a></div>
<!-- /wp:button --></div>
<!-- /wp:buttons --></div>
<!-- /wp:column --></div>
<!-- /wp:columns --></div>
<!-- /wp:group -->
