<?php
/**
 * Title: Hero — visual
 * Slug: agency-block-theme/hero-visual
 * Categories: agency, featured
 * Keywords: hero, image, intro, header
 * Viewport Width: 1400
 */

$hero_image = esc_url(get_theme_file_uri('assets/hero-atelier.svg'));
?>
<!-- wp:group {"align":"full","className":"agency-hero","style":{"background":{"backgroundImage":{"url":"<?php echo $hero_image; ?>","source":"file"},"backgroundSize":"cover","backgroundPosition":"center center"},"spacing":{"padding":{"top":"var:preset|spacing|80","bottom":"var:preset|spacing|70","left":"var:preset|spacing|50","right":"var:preset|spacing|50"}}},"layout":{"type":"constrained","contentSize":"1216px"}} -->
<div class="wp-block-group alignfull agency-hero has-background" style="background-image:url(<?php echo $hero_image; ?>);background-size:cover;background-position:center center;padding-top:var(--wp--preset--spacing--80);padding-bottom:var(--wp--preset--spacing--70);padding-left:var(--wp--preset--spacing--50);padding-right:var(--wp--preset--spacing--50)">
	<!-- wp:group {"className":"agency-hero__inner","layout":{"type":"default"}} -->
	<div class="wp-block-group agency-hero__inner">
	<!-- wp:group {"className":"agency-hero__copy","layout":{"type":"default"}} -->
	<div class="wp-block-group agency-hero__copy">
		<!-- wp:paragraph {"className":"agency-overline","textColor":"base","style":{"typography":{"textTransform":"uppercase","letterSpacing":"0.05em","fontWeight":"500"}}} -->
		<p class="agency-overline has-base-color has-text-color" style="font-weight:500;letter-spacing:0.05em;text-transform:uppercase">Independent studio</p>
		<!-- /wp:paragraph -->

		<!-- wp:heading {"level":1,"fontSize":"xxx-large","textColor":"base"} -->
		<h1 class="wp-block-heading has-base-color has-text-color has-xxx-large-font-size">Design that earns attention.</h1>
		<!-- /wp:heading -->

		<!-- wp:paragraph {"className":"agency-hero__description","textColor":"base","fontSize":"large"} -->
		<p class="agency-hero__description has-base-color has-text-color has-large-font-size">We build brands, websites and commerce experiences for businesses that would rather be distinct than decorative.</p>
		<!-- /wp:paragraph -->

		<!-- wp:buttons {"style":{"spacing":{"margin":{"top":"var:preset|spacing|30"}}}} -->
		<div class="wp-block-buttons" style="margin-top:var(--wp--preset--spacing--30)">
			<!-- wp:button -->
			<div class="wp-block-button"><a class="wp-block-button__link wp-element-button" href="/contact/">Start a project</a></div>
			<!-- /wp:button -->
		</div>
		<!-- /wp:buttons -->
	</div>
	<!-- /wp:group -->
	</div>
	<!-- /wp:group -->
</div>
<!-- /wp:group -->
