<?php
/**
 * Title: Product drop — poster
 * Slug: agency-block-theme/store-poster-drop
 * Categories: agency-commerce
 * Keywords: store, drop, launch, poster, outline, zigzag, editorial
 * Viewport Width: 1400
 * Description: Launch page for one product or collection: full-bleed outline poster headline on contrast, the product framed on an arch colour field with a pill fact chip, a zigzag edge into the drop's live product grid and a benefit ticker. Replace every [Slot: …] marker with supplied client copy; never add a countdown or launch date that is not confirmed. Pair it with the Poster or Editorial style variation.
 */
if (!defined('ABSPATH')) { exit; }
?>
<!-- wp:group {"align":"full","backgroundColor":"contrast","textColor":"base","style":{"spacing":{"padding":{"top":"var:preset|spacing|80","bottom":"var:preset|spacing|70","left":"var:preset|spacing|50","right":"var:preset|spacing|50"}}},"layout":{"type":"constrained","contentSize":"1216px"}} -->
<div class="wp-block-group alignfull has-base-color has-contrast-background-color has-text-color has-background" style="padding-top:var(--wp--preset--spacing--80);padding-right:var(--wp--preset--spacing--50);padding-bottom:var(--wp--preset--spacing--70);padding-left:var(--wp--preset--spacing--50)">
	<!-- wp:agency-ui/display-heading {"level":"h1","size":"3xl","treatment":"outline","tone":"inverse","uppercase":true,"align":"center","eyebrow":"[Slot: drop label — e.g. collection or edition name]","text":"[Slot: drop name]"} /-->
	<!-- wp:columns {"verticalAlignment":"center","style":{"spacing":{"blockGap":{"left":"var:preset|spacing|70"},"margin":{"top":"var:preset|spacing|60"}}}} -->
	<div class="wp-block-columns are-vertically-aligned-center" style="margin-top:var(--wp--preset--spacing--60)">
		<!-- wp:column {"verticalAlignment":"center","width":"50%","className":"agency-layer-stage"} -->
		<div class="wp-block-column is-vertically-aligned-center agency-layer-stage" style="flex-basis:50%">
			<!-- wp:agency-ui/layered-media {"variant":"field","fieldShape":"arch","tone":"accent","ratio":"portrait","eager":true,"productAlt":"[Slot: describe the product cutout]"} /-->
			<!-- wp:agency-ui/sticker {"shape":"pill","tone":"surface","rotate":-4,"placement":"bottom-start","label":"[Slot: verified material or origin fact]"} /-->
		</div>
		<!-- /wp:column -->
		<!-- wp:column {"verticalAlignment":"center","width":"50%"} -->
		<div class="wp-block-column is-vertically-aligned-center" style="flex-basis:50%">
			<!-- wp:heading {"fontSize":"xx-large"} -->
			<h2 class="wp-block-heading has-xx-large-font-size">[Slot: product name or drop subheading]</h2>
			<!-- /wp:heading -->
			<!-- wp:paragraph {"fontSize":"large"} -->
			<p class="has-large-font-size">[Slot: why this drop exists — two sentences of client copy]</p>
			<!-- /wp:paragraph -->
			<!-- wp:list -->
			<ul class="wp-block-list">
				<!-- wp:list-item -->
				<li>[Slot: verified specification]</li>
				<!-- /wp:list-item -->
				<!-- wp:list-item -->
				<li>[Slot: verified specification]</li>
				<!-- /wp:list-item -->
				<!-- wp:list-item -->
				<li>[Slot: verified specification]</li>
				<!-- /wp:list-item -->
			</ul>
			<!-- /wp:list -->
			<!-- wp:buttons -->
			<div class="wp-block-buttons">
				<!-- wp:button {"backgroundColor":"tertiary","textColor":"contrast"} -->
				<div class="wp-block-button"><a class="wp-block-button__link has-contrast-color has-tertiary-background-color has-text-color has-background wp-element-button" href="/shop/">[Slot: primary call to action]</a></div>
				<!-- /wp:button -->
			</div>
			<!-- /wp:buttons -->
		</div>
		<!-- /wp:column -->
	</div>
	<!-- /wp:columns -->
</div>
<!-- /wp:group -->

<!-- wp:agency-ui/shape-divider {"shape":"zigzag","position":"top","tone":"contrast","height":"sm"} /-->

<!-- wp:agency-storefront/product-grid {"title":"[Slot: drop products heading]","limit":4,"columns":4,"cardTone":"contrast","orderby":"date"} /-->

<!-- wp:agency-storefront/marquee {"autoplay":true,"speed":"medium","tone":"soft","label":"Drop details","items":[{"label":"[Slot: verified benefit]","url":""},{"label":"[Slot: verified shipping or returns fact]","url":""},{"label":"[Slot: verified benefit]","url":""}]} /-->
