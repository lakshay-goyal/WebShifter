<?php
/**
 * Title: Collection — lookbook
 * Slug: agency-block-theme/collection-lookbook
 * Categories: agency-commerce
 * Keywords: collection, category, lookbook, gallery, editorial
 * Block Types: core/gallery
 * Viewport Width: 1280
 * Description: An image row between the collection header and the products (Shopify collection-layout lookbook). Replace each image and its alt text.
 */
if (!defined('ABSPATH')) { exit; }
?>
<!-- wp:group {"className":"storefront-container storefront-lookbook","layout":{"type":"default"}} -->
<div class="wp-block-group storefront-container storefront-lookbook"><!-- wp:heading -->
<h2 class="wp-block-heading">The collection, styled</h2>
<!-- /wp:heading -->

<!-- wp:gallery {"columns":3,"linkTo":"none","className":"storefront-lookbook__gallery"} -->
<figure class="wp-block-gallery has-nested-images columns-3 is-cropped storefront-lookbook__gallery"><?php foreach (['work-1', 'work-2', 'work-3'] as $file) : ?><!-- wp:image {"sizeSlug":"large","linkDestination":"none"} -->
<figure class="wp-block-image size-large"><img src="<?php echo esc_url(get_theme_file_uri('/assets/' . $file . '.svg')); ?>" alt="Replace with a described lookbook image"/></figure>
<!-- /wp:image --><?php endforeach; ?></figure>
<!-- /wp:gallery -->
</div>
<!-- /wp:group -->
