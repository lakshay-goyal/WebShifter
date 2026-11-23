---
title: Ecommerce Pattern Research - 2026
date: 2026-10-19
purpose: Evidence-based variant catalog of e-commerce UI components observed on leading storefronts, for codegen agents building client storefronts.
---

# Ecommerce Pattern Research — 2026

Reviewed 2026-10-19 from public pages only (no authenticated flows, no native-app audit). Marketplaces change frequently; verify before reuse. No proprietary assets reproduced. Primary sources: Baymard Institute benchmarks, NN/g product-page and breadcrumb guidelines, Shopify/Polaris docs and Dawn theme convention, Amazon/Flipkart/Myntra/Meesho, Redbubble/Printify/Printful, Croma/Best Buy/Newegg pages.

## A. Per-component variant catalog

- **BUTTON** — "ADD TO CART" solid primary (Amazon yellow; Flipkart blue); "Buy Now" / "Buy at Amazon" solid secondary; "See all buying options" / "More buying options" (Amazon PDP with multiple sellers); "ADD TO BAG" (Myntra); icon-only heart for Wishlist/Save (Flipkart, Myntra; must work as guest — [Baymard](https://baymard.com/research-articles/current-state-ecommerce-product-page-ux)); express wallet buttons (Shop Pay, PayPal, GPay, UPI); states sold-out→"Notify Me", loading→"Adding…", success→"Added ✓". One primary per viewport; full-width on mobile PDP ([Baymard checkout: 35% conversion uplift from redesign](https://baymard.com/research-articles/current-state-of-checkout-ux)).
- **BADGE** — Marketplace: "Bestseller", "Amazon's Choice", "Best Seller" (Amazon), "Deal of the Day" and "Assured"/"F-Assured" quality badge ([Flipkart](https://www.flipkart.com/), [F-Assured history](https://www.firstpost.com/tech/news-analysis/after-flipkart-first-heres-assured-to-take-on-amazon-prime-what-you-need-to-know-3687195.html/amp)), "Limited time deal", "% off" corner ribbon (Myntra). Storefront (Shopify [Dawn](https://community.shopify.com/t/dawn-theme-v15-0-0-how-to-remove-the-sold-out-badge-from-a-single-collection/336340)): default "Sale" and "Sold Out" badges plus "New"/"Low stock" copies. POD: "Designed and sold by <artist>" attribution ([Redbubble](https://www.redbubble.com/shop/all+products)). Shapes: top-left thumbnail ribbon, small rounded chip, outline pill for delivery/trust.
- **PRODUCT CARD** — grid card (2-up mobile/4–5-up desktop), spec-led list row (electronics), carousel card ("Similar products"), bundle card, "Sponsored" card. Anatomy: image (≥3 thumbnails on hover/swipe — [Baymard #2](https://baymard.com/research-articles/current-state-product-list-and-filtering)), swatch row combining color variations in one item ([Debenhams via Baymard](https://baymard.com/research-articles/combine-variations-one-list-item)), consistent + visually distinct attributes (64%/40% fail — [Baymard](https://baymard.com/research-articles/list-item-design-ecommerce)), title, star row, price block, delivery line, heart icon.
- **PRICE** — "₹1,299" + grey struck "M.R.P. ₹2,599 (50% off)" (Myntra); "Special Price" + "Get extra X% off" + "Bank Offer" bullets (Flipkart). US: MSRP vs selling price (Amazon PDP). Unit price "$0.21/serving" (The Vitamin Shoppe via [Baymard](https://baymard.com/research-articles/price-per-unit)); "EMI from ₹2,416/month", "No Cost EMI up to 24 months" ([Croma](https://www.croma.com/lp-festive-offers)); price range for variants; "inclusive of all taxes" microcopy.
- **RATING** — half-star row + "4.6★ 85,423 Ratings" (Flipkart), "4.3 (12.5k)" (Myntra); 5→1 distribution bars (Amazon, Best Buy); "Verified Purchase"; review sort/filter; reviewer-photo carousel and staff replies to negatives (89% don't — [Baymard](https://baymard.com/research-articles/respond-to-negative-user-reviews)).
- **VARIANT/SIZE PICKER** — size as exposed button grid, not dropdown (57% don't; [Marks & Spencer good / Adidas bad, Baymard](https://baymard.com/research-articles/current-state-ecommerce-product-page-ux)); sold-out sizes disabled/struck with "Notify me"; color circles (~36px, ring when selected); swatch thumbnails on PDP; "More Colors (n)" on card; "Size Guide" modal; fit meter.
- **QUANTITY STEPPER** — "− 1 +" buttons or buttons + editable field (97% don't; [Walmart hybrid, Baymard](https://baymard.com/research-articles/current-state-of-checkout-ux)); auto-apply on change; max-order caps ("Max 5 per order"); 44px targets on mobile; appears on PDP and cart line.
- **CART LINE ITEM** — thumbnail, title link, variant line ("Size: M / Black"), unit price, stepper, "Remove"/"Delete", "Save for later"/"Move to wishlist" (Amazon), stock note ("Only 3 left"), price-drop flag, free-shipping progress ("₹200 away"), subtotal "(3 items)", promo accordion, "Proceed to Checkout" + wallets.
- **SEARCH INPUT** — placeholder "Search for products, brands and more" (Flipkart); grouped suggestions (Products/Categories/Brands), recent and trending searches, clear button, voice/camera (Amazon Lens), result count, zero-result suggestions.
- **FILTERS** — desktop sidebar vs mobile "Filters" bottom sheet + horizontal chips; 5 essential types: price, ratings, color, size, brand (51% don't — [Baymard](https://baymard.com/research-articles/5-essential-filters)); applied-filter chips with X and "Clear all" ([Home Depot via Baymard](https://baymard.com/research-articles/how-to-design-applied-filters)); multi-select within a type (14% don't); option counts.
- **BREADCRUMBS** — "Home > Electronics > Cameras" separated by ">", current page unlinked, full trail desktop, truncated to 1–2 levels mobile ([Best Buy via NN/g](https://www.nngroup.com/articles/breadcrumbs/)).
- **PAGINATION** — numbered + prev/next with "1–48 of 2,000", "Load more" button, infinite scroll; keep linkable pages for SEO/deep links.
- **DELIVERY PROMISE/ETA** — pincode field "Enter delivery pincode" → "Delivery by Tuesday 12 Aug | Free"; show date not speed (48% don't), cutoff as countdown ("Order in the next 43 min…", Best Buy; 83% don't), stock-aware "In stock / Only 2 left", pickup selectable in shipping step (52% don't — all [Baymard checkout](https://baymard.com/research-articles/current-state-of-checkout-ux)).
- **TRUST/ALERT BANNERS** — sale strip, "7 Days Return" and COD reassurance ([Meesho](https://www.meesho.com/)), "100% Original Products" (Myntra), "Secure Checkout" + payment icons, free-shipping threshold; Polaris Banner tones info/success/warning/critical ([Polaris](https://polaris.shopify.com/components)).
- **EMPTY STATES** — empty cart ("Your cart is empty" + "Shop bestsellers"), no-results ("No results for 'xyz'" + suggested searches), empty wishlist, error/retry; Polaris EmptyState (image, heading, action).
- **SKELETON LOADERS** — card skeleton (thumb block + 2 text lines + price line), PDP skeleton (gallery + buy box), thread shimmer; Polaris SkeletonPage/BodyText/Thumbnail; reserve space to avoid layout shift.
- **TOASTS** — persistent "Added to cart" feedback with "View cart" action ([NN/g cart feedback](https://www.nngroup.com/articles/cart-feedback/)), "Added to wishlist", "Removed — Undo", error variants; Polaris Toast.
- **CHECKOUT FIELDS** — single column; mark both required (*) and optional (Walmart; 61% don't); hide "Address line 2" behind link (75% don't); "shipping = billing" checkbox over radios; adaptive inline errors ("Your card number is incomplete", Away) since 94% of sites don't; phone with reason (49% don't); OTP: 6-box code input, numeric, `autocomplete="one-time-code"` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/autocomplete)), resend timer; guest checkout most prominent (62% don't — all [Baymard checkout](https://baymard.com/research-articles/current-state-of-checkout-ux)).
- **STEPPER (checkout)** — "Cart → Information → Shipping → Payment" (Shopify wording), numbered/labeled steps or progress bar, completed = check, accordion steps expanding in place, order-review step.
- **MODAL/DIALOG** — size chart, image zoom lightbox, store picker, promo entry; focus trap + Esc, labelled ([WAI-ARIA dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)).
- **DRAWER/SHEET (cart drawer)** — right side drawer desktop, bottom sheet mobile: "Cart (3)", line items, subtotal, free-ship progress, "View cart"/"Checkout", upsell row (Shopify theme convention).
- **TABS** — PDP "Description | Additional Info | Reviews"; review/Q&A tabs; mobile often swaps to accordion ([NN/g](https://www.nngroup.com/videos/accordions-on-mobile/)).
- **ACCORDION** — mobile PDP sections (Description, Delivery & Returns, FAQs), FAQ page, collapsed filter groups with counts; multi-open common.
- **TOOLTIP** — info icon beside EMI/size/delivery labels; hover desktop, tap/popover mobile; supplemental only ([WAI-ARIA tooltip](https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/)).

## B. Cross-cutting conventions

- **Price formatting** — currency symbol tight to amount; INR whole rupees, USD two decimals; label struck value "M.R.P."/"List"; discount % in red/orange, never blue; "You save ₹X"; "inclusive of all taxes" (India).
- **Discount display** — order: selling price, then struck MRP, then % off (Myntra); or "Special Price" hero + "Get extra %" stack (Flipkart); deal countdown "Ends in mm:ss".
- **Stock messaging** — "In stock", "Only 3 left", "Sold Out" overlay, "Notify me", availability date when out.
- **Urgency/scarcity** — "Deal of the Day", "Limited time deal", "x sold in 24h", "Only n left at this price"; keep honest (Baymard flags deceptive urgency as abandonment risk).
- **CTA hierarchy** — single solid primary; "Buy Now" express above or beside; wishlist as icon ghost; wallet express checkout (Shop Pay/PayPal/UPI) first; sticky mobile bar repeating price + "Add to bag".
- **Trust signals** — payment-method logos, "Secure Checkout", return window on PDP (44% don't), rating volume, "Assured"/"Verified seller", free-shipping threshold meter.
- **Mobile patterns** — sticky bottom buy bar, bottom tab nav (Home/Categories/Bag/Account), pincode-gated promises, filters as sheet, breadcrumb truncation, ≥44px targets.
- **Accessibility** — visible focus, 24px min target (WCAG 2.2 AA), 44px+ recommended and ~1cm NN/g touch target, `aria-live` for cart/toast updates, `aria-label` on icon-only controls, focus-trapped modals, `inputmode`/`autocomplete` on checkout and OTP fields, alt text on product imagery.

## C. What makes it feel like e-commerce, not generic

1. Price line composition: bold final price + grey struck MRP + red "50% off".
2. Corner badge ribbon on the thumbnail (Bestseller green, Deal yellow, Limited-time orange).
3. Star row with half-stars plus count "4.6★ (85k)".
4. Wishlist heart top-right of card, ghost→filled red.
5. ~36px swatch circles with selected ring + "More colors" dots.
6. Card aspect ratio ~3:4–4:5, white background, hairline border, small radius, no heavy shadow.
7. "Free Delivery" or "Get it by Tue" line with small truck icon under price.
8. EMI line: "EMI from ₹999/mo · View plans".
9. Sticky mobile add-to-cart bar showing price + "Add to bag".
10. Cart icon with count badge circle ("Bag (3)").
11. "Sold Out" grey overlay on the thumbnail.
12. Free-shipping progress "₹200 away from free delivery".
13. Rating distribution bars on PDP next to average.
14. "inclusive of all taxes" and return microcopy near the buy button.
15. Payment-logo trust strip + "Secure Checkout" before the pay CTA.
