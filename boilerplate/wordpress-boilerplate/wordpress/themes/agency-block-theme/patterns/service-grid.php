<?php
/**
 * Title: Service grid — three disciplines
 * Slug: agency-block-theme/service-grid
 * Categories: agency, featured
 * Keywords: services, disciplines, grid
 * Viewport Width: 1400
 */

$images = [
    esc_url(get_theme_file_uri('assets/service-1.svg')),
    esc_url(get_theme_file_uri('assets/service-2.svg')),
    esc_url(get_theme_file_uri('assets/service-3.svg')),
];

$services = [
    ['title' => 'Brand', 'copy' => 'Positioning, identity and the language a business uses to explain itself.', 'alt' => 'Evergreen circle and gold dot on a warm background'],
    ['title' => 'Web', 'copy' => 'Editorial systems and block-based WordPress builds that age well.', 'alt' => 'Green, white and terracotta panels on a sage background'],
    ['title' => 'Commerce', 'copy' => 'WooCommerce storefronts, integrations and operational tooling.', 'alt' => 'Green hill and terracotta sun on a sand background'],
];
?>
<!-- wp:group {"align":"wide","className":"agency-section agency-services","style":{"spacing":{"padding":{"top":"var:preset|spacing|70","bottom":"var:preset|spacing|70"}}},"layout":{"type":"constrained","contentSize":"1216px"}} -->
<div class="wp-block-group alignwide agency-section agency-services" style="padding-top:var(--wp--preset--spacing--70);padding-bottom:var(--wp--preset--spacing--70)">
	<!-- wp:group {"className":"agency-section__header","layout":{"type":"flex","justifyContent":"space-between","verticalAlignment":"center","flexWrap":"wrap"}} -->
	<div class="wp-block-group agency-section__header">
		<!-- wp:group {"layout":{"type":"default"}} -->
		<div class="wp-block-group">
			<!-- wp:paragraph {"className":"agency-overline","textColor":"muted"} -->
			<p class="agency-overline has-muted-color has-text-color">What we do</p>
			<!-- /wp:paragraph -->
			<!-- wp:heading {"fontSize":"xx-large"} -->
			<h2 class="wp-block-heading has-xx-large-font-size">Three disciplines, one team</h2>
			<!-- /wp:heading -->
		</div>
		<!-- /wp:group -->
		<!-- wp:buttons -->
		<div class="wp-block-buttons">
			<!-- wp:button {"className":"is-style-outline"} -->
			<div class="wp-block-button is-style-outline"><a class="wp-block-button__link wp-element-button" href="/contact/">Start a project</a></div>
			<!-- /wp:button -->
		</div>
		<!-- /wp:buttons -->
	</div>
	<!-- /wp:group -->

	<!-- wp:group {"className":"agency-service-grid","style":{"spacing":{"margin":{"top":"var:preset|spacing|60"}}},"layout":{"type":"grid","columnCount":3}} -->
	<div class="wp-block-group agency-service-grid" style="margin-top:var(--wp--preset--spacing--60)">
		<?php foreach ($services as $index => $service) : ?>
		<!-- wp:group {"className":"agency-service-card","layout":{"type":"default"}} -->
		<div class="wp-block-group agency-service-card">
			<!-- wp:image {"url":"<?php echo $images[$index]; ?>","alt":"<?php echo esc_attr($service['alt']); ?>","className":"agency-card-media agency-card-media--wide","sizeSlug":"large","linkDestination":"none"} -->
			<figure class="wp-block-image size-large agency-card-media agency-card-media--wide"><img src="<?php echo $images[$index]; ?>" alt="<?php echo esc_attr($service['alt']); ?>"/></figure>
			<!-- /wp:image -->
			<!-- wp:heading {"level":3,"fontSize":"x-large"} -->
			<h3 class="wp-block-heading has-x-large-font-size"><?php echo esc_html($service['title']); ?></h3>
			<!-- /wp:heading -->
			<!-- wp:paragraph {"textColor":"muted"} -->
			<p class="has-muted-color has-text-color"><?php echo esc_html($service['copy']); ?></p>
			<!-- /wp:paragraph -->
		</div>
		<!-- /wp:group -->
		<?php endforeach; ?>
	</div>
	<!-- /wp:group -->
</div>
<!-- /wp:group -->
