<?php
/**
 * Title: Store home — bold DTC colour block
 * Slug: agency-block-theme/store-bold-dtc
 * Categories: agency-commerce
 * Keywords: store, home, bold, dtc, colour block, sticker, marquee, wave
 * Viewport Width: 1400
 * Description: Art-directed home: oversized overlap headline, product cutout over a blob colour field with a fact sticker, a wavy section edge, an autoplay benefit ticker, a colour-blocked product shelf and stat chips. Every [Slot: …] marker is client copy to replace; stickers and chips carry only verified product facts. Pair it with the Bold DTC or Playful style variation.
 */
if (!defined('ABSPATH')) { exit; }
?>
<!-- wp:group {"align":"full","className":"is-style-agency-wave-bottom","backgroundColor":"primary","textColor":"base","style":{"spacing":{"padding":{"top":"var:preset|spacing|80","bottom":"var:preset|spacing|60","left":"var:preset|spacing|50","right":"var:preset|spacing|50"}}},"layout":{"type":"constrained","contentSize":"1216px"}} -->
<div class="wp-block-group alignfull is-style-agency-wave-bottom has-base-color has-primary-background-color has-text-color has-background" style="padding-top:var(--wp--preset--spacing--80);padding-right:var(--wp--preset--spacing--50);padding-bottom:var(--wp--preset--spacing--60);padding-left:var(--wp--preset--spacing--50)">
	<!-- wp:columns {"verticalAlignment":"center","style":{"spacing":{"blockGap":{"left":"var:preset|spacing|70"}}}} -->
	<div class="wp-block-columns are-vertically-aligned-center">
		<!-- wp:column {"verticalAlignment":"center","width":"55%"} -->
		<div class="wp-block-column is-vertically-aligned-center" style="flex-basis:55%">
			<!-- wp:agency-ui/display-heading {"level":"h1","size":"2xl","treatment":"overlap","tone":"inverse","eyebrow":"[Slot: eyebrow — product line or season]","text":"[Slot: hero headline, 2–5 words]"} /-->
			<!-- wp:paragraph {"fontSize":"large"} -->
			<p class="has-large-font-size">[Slot: one-sentence product promise in the client's voice]</p>
			<!-- /wp:paragraph -->
			<!-- wp:buttons -->
			<div class="wp-block-buttons">
				<!-- wp:button {"backgroundColor":"base","textColor":"contrast"} -->
				<div class="wp-block-button"><a class="wp-block-button__link has-contrast-color has-base-background-color has-text-color has-background wp-element-button" href="/shop/">[Slot: primary call to action]</a></div>
				<!-- /wp:button -->
			</div>
			<!-- /wp:buttons -->
		</div>
		<!-- /wp:column -->
		<!-- wp:column {"verticalAlignment":"center","width":"45%","className":"agency-layer-stage"} -->
		<div class="wp-block-column is-vertically-aligned-center agency-layer-stage" style="flex-basis:45%">
			<!-- wp:agency-ui/layered-media {"fieldShape":"blob","tone":"accent","tilt":-6,"eager":true,"productAlt":"[Slot: describe the product cutout]"} /-->
			<!-- wp:agency-ui/sticker {"shape":"burst","tone":"surface","rotate":12,"placement":"top-end","value":"[Slot: stat]","label":"[Slot: verified product fact]"} /-->
		</div>
		<!-- /wp:column -->
	</div>
	<!-- /wp:columns -->
</div>
<!-- /wp:group -->

<!-- wp:agency-storefront/marquee {"autoplay":true,"speed":"slow","tone":"contrast","label":"Product benefits","items":[{"label":"[Slot: verified benefit]","url":""},{"label":"[Slot: verified benefit]","url":""},{"label":"[Slot: verified benefit]","url":""},{"label":"[Slot: verified benefit]","url":""}]} /-->

<!-- wp:group {"align":"full","style":{"spacing":{"padding":{"top":"var:preset|spacing|80","bottom":"var:preset|spacing|70"}}},"layout":{"type":"constrained","contentSize":"1216px"}} -->
<div class="wp-block-group alignfull" style="padding-top:var(--wp--preset--spacing--80);padding-bottom:var(--wp--preset--spacing--70)">
	<!-- wp:heading {"textAlign":"center","className":"is-style-agency-oversized"} -->
	<h2 class="wp-block-heading has-text-align-center is-style-agency-oversized">[Slot: shelf headline]</h2>
	<!-- /wp:heading -->
	<!-- wp:agency-storefront/product-grid {"title":"[Slot: shelf subheading]","limit":8,"columns":4,"cardTone":"cycle","orderby":"date"} /-->
</div>
<!-- /wp:group -->

<!-- wp:group {"align":"full","className":"is-style-agency-wave-top","backgroundColor":"secondary","textColor":"contrast","style":{"spacing":{"padding":{"bottom":"var:preset|spacing|80","left":"var:preset|spacing|50","right":"var:preset|spacing|50"}}},"layout":{"type":"constrained","contentSize":"1216px"}} -->
<div class="wp-block-group alignfull is-style-agency-wave-top has-contrast-color has-secondary-background-color has-text-color has-background" style="padding-right:var(--wp--preset--spacing--50);padding-bottom:var(--wp--preset--spacing--80);padding-left:var(--wp--preset--spacing--50)">
	<!-- wp:columns {"verticalAlignment":"center"} -->
	<div class="wp-block-columns are-vertically-aligned-center">
		<!-- wp:column {"verticalAlignment":"center"} -->
		<div class="wp-block-column is-vertically-aligned-center">
			<!-- wp:agency-ui/display-heading {"size":"xl","treatment":"shadow","text":"[Slot: why-it-works headline]"} /-->
			<!-- wp:paragraph -->
			<p>[Slot: two sentences on ingredients, materials or process, from supplied client facts]</p>
			<!-- /wp:paragraph -->
		</div>
		<!-- /wp:column -->
		<!-- wp:column {"verticalAlignment":"center"} -->
		<div class="wp-block-column is-vertically-aligned-center">
			<!-- wp:group {"layout":{"type":"flex","flexWrap":"wrap","justifyContent":"center"},"style":{"spacing":{"blockGap":"var:preset|spacing|40"}}} -->
			<div class="wp-block-group">
				<!-- wp:paragraph {"className":"is-style-agency-stat-chip"} -->
				<p class="is-style-agency-stat-chip">[Slot: verified stat]</p>
				<!-- /wp:paragraph -->
				<!-- wp:paragraph {"className":"is-style-agency-sticker"} -->
				<p class="is-style-agency-sticker">[Slot: verified claim]</p>
				<!-- /wp:paragraph -->
				<!-- wp:paragraph {"className":"is-style-agency-stat-chip"} -->
				<p class="is-style-agency-stat-chip">[Slot: verified stat]</p>
				<!-- /wp:paragraph -->
			</div>
			<!-- /wp:group -->
		</div>
		<!-- /wp:column -->
	</div>
	<!-- /wp:columns -->
</div>
<!-- /wp:group -->
