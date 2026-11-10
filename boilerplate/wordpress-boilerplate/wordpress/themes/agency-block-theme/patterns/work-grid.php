<?php
/**
 * Title: Work grid — selected projects
 * Slug: agency-block-theme/work-grid
 * Categories: agency, featured
 * Keywords: work, projects, portfolio, grid
 * Viewport Width: 1400
 */

$images = [
    esc_url(get_theme_file_uri('assets/work-1.svg')),
    esc_url(get_theme_file_uri('assets/work-2.svg')),
    esc_url(get_theme_file_uri('assets/work-3.svg')),
    esc_url(get_theme_file_uri('assets/work-4.svg')),
];

$projects = [
    ['title' => 'Northline Coffee', 'meta' => 'Brand identity, packaging', 'alt' => 'Green arch and terracotta disc on a sand background'],
    ['title' => 'Field Notes', 'meta' => 'Editorial website, WordPress', 'alt' => 'Gold orbital form on a charcoal background'],
    ['title' => 'Atelier Sable', 'meta' => 'Art direction, digital', 'alt' => 'Green columns and a terracotta arc on a cream background'],
    ['title' => 'Common Ground', 'meta' => 'Commerce, design system', 'alt' => 'Overlapping green, white and gold blocks on a sage background'],
];
?>
<!-- wp:group {"align":"wide","anchor":"work","className":"agency-section agency-work","style":{"spacing":{"padding":{"top":"var:preset|spacing|70","bottom":"var:preset|spacing|70"}}},"layout":{"type":"constrained","contentSize":"1216px"}} -->
<div id="work" class="wp-block-group alignwide agency-section agency-work" style="padding-top:var(--wp--preset--spacing--70);padding-bottom:var(--wp--preset--spacing--70)">
	<!-- wp:group {"className":"agency-section__header","layout":{"type":"flex","justifyContent":"space-between","verticalAlignment":"center","flexWrap":"wrap"}} -->
	<div class="wp-block-group agency-section__header">
		<!-- wp:group {"layout":{"type":"default"}} -->
		<div class="wp-block-group">
			<!-- wp:paragraph {"className":"agency-overline","textColor":"muted"} -->
			<p class="agency-overline has-muted-color has-text-color">Selected work</p>
			<!-- /wp:paragraph -->
			<!-- wp:heading {"fontSize":"xx-large"} -->
			<h2 class="wp-block-heading has-xx-large-font-size">Recent projects</h2>
			<!-- /wp:heading -->
		</div>
		<!-- /wp:group -->
		<!-- wp:buttons -->
		<div class="wp-block-buttons">
			<!-- wp:button {"className":"is-style-outline"} -->
			<div class="wp-block-button is-style-outline"><a class="wp-block-button__link wp-element-button" href="/about/">About the studio</a></div>
			<!-- /wp:button -->
		</div>
		<!-- /wp:buttons -->
	</div>
	<!-- /wp:group -->

	<!-- wp:group {"className":"agency-work-grid","style":{"spacing":{"margin":{"top":"var:preset|spacing|60"}}},"layout":{"type":"grid","columnCount":4}} -->
	<div class="wp-block-group agency-work-grid" style="margin-top:var(--wp--preset--spacing--60)">
		<?php foreach ($projects as $index => $project) : ?>
		<!-- wp:group {"className":"agency-work-card","layout":{"type":"default"}} -->
		<div class="wp-block-group agency-work-card">
			<!-- wp:image {"url":"<?php echo $images[$index]; ?>","alt":"<?php echo esc_attr($project['alt']); ?>","className":"agency-card-media","sizeSlug":"large","linkDestination":"none"} -->
			<figure class="wp-block-image size-large agency-card-media"><img src="<?php echo $images[$index]; ?>" alt="<?php echo esc_attr($project['alt']); ?>"/></figure>
			<!-- /wp:image -->
			<!-- wp:heading {"level":3,"fontSize":"large"} -->
			<h3 class="wp-block-heading has-large-font-size"><?php echo esc_html($project['title']); ?></h3>
			<!-- /wp:heading -->
			<!-- wp:paragraph {"textColor":"muted","fontSize":"small"} -->
			<p class="has-muted-color has-text-color has-small-font-size"><?php echo esc_html($project['meta']); ?></p>
			<!-- /wp:paragraph -->
		</div>
		<!-- /wp:group -->
		<?php endforeach; ?>
	</div>
	<!-- /wp:group -->
</div>
<!-- /wp:group -->
