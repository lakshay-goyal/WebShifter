<?php
/**
 * Title: Store home — playful campaign
 * Slug: agency-block-theme/store-playful-campaign
 * Categories: agency-commerce
 * Keywords: store, campaign, playful, editorial
 * Viewport Width: 1280
 * Description: Original-asset campaign composition with an autoplay benefit ticker, mosaic collections, a colour-blocked product rail and a verified-offer panel. Every [Slot: …] marker is client copy to replace; publish the offer panel only when eligibility and dates are confirmed. Pair it with the Playful style variation.
 */
if (!defined('ABSPATH')) { exit; }
?>
<!-- wp:agency-storefront/hero {"variant":"split","tone":"muted","title":"[Slot: campaign headline]","description":"[Slot: one-sentence launch story from approved client copy]","actionLabel":"[Slot: call to action]"} /-->
<!-- wp:agency-storefront/marquee {"autoplay":true,"speed":"slow","tone":"contrast","label":"Campaign benefits","items":[{"label":"[Slot: verified client benefit]","url":""},{"label":"[Slot: verified client benefit]","url":""},{"label":"[Slot: verified client benefit]","url":""}]} /-->
<!-- wp:agency-ui/shape-divider {"shape":"blob","tone":"subtle","height":"md"} /-->
<!-- wp:agency-storefront/collection-grid {"title":"[Slot: collections heading]","variant":"mosaic","limit":4,"columns":4} /-->
<!-- wp:agency-storefront/product-grid {"title":"[Slot: featured products heading]","limit":8,"columns":4,"variant":"rail","orderby":"date","cardTone":"cycle"} /-->
<!-- wp:agency-storefront/promo-banner {"variant":"overlay","title":"[Slot: current campaign name]","description":"[Slot: offer description — only when eligibility and dates are confirmed]","actionLabel":"[Slot: campaign call to action]","actionUrl":"/collections/","legal":"<p>[Slot: actual terms, eligibility and expiry]</p>"} /-->
<!-- wp:agency-storefront/feature-grid {"title":"[Slot: value proposition heading]","variant":"cards","items":[{"title":"[Slot: client value proposition]","description":"[Slot: supporting client fact]"}]} /-->
