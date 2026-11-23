---
title: Skill Component Requirements - Brief
updated: 2026-10-19
source: .agents/skills/storefront-best-practices/reference/**
audience: design-system maintainers building storefront contracts
status: working
---
# Skill Component Requirements — Engineering Brief

Condensed from the `storefront-best-practices` skill docs. "Adapter" = runtime/backend behaviour (fetching, forms, persistence, focus) a CSS reference must not fake.

## 1. Site header / Navbar
**Variants:** desktop horizontal nav; mobile hamburger drawer (left slide, 80–85% width, full height, scrollable, backdrop). Simple dropdown <10 top-level; megamenu 10+; never megamenu on mobile.
**Data (adapter):** categories MUST come from the backend — never hardcoded ("#1 most common mistake"); 4–7 top-level ideal, max 10; backend ordering, identical desktop/mobile; cache 5–10 min.
**States:** signed-out ("Sign In" + icon) vs signed-in (name/initials + dropdown: Account, Orders, Wishlist, Sign Out). Cart badge hidden at 0, count 1–99, then "99+"; count inside the accessible name ("Shopping cart with 3 items").
**A11y/mobile:** `<header>`+`<nav>`; drawer `role="dialog" aria-modal="true"`; hamburger label + `aria-expanded`; `aria-live="polite"` count; `aria-current="page"`; 4.5:1; 44×44px targets; cart and search never move into the drawer.
**Pitfalls:** hardcoded categories; price not count in badge; stale count (optimistic, revert on error); hover-only dropdowns; device-inconsistent order.

## 2. Megamenu
**Breakpoint:** >1024px only; below that, hamburger.
**Layout:** navbar `position:relative`; panel `position:absolute; left:0; right:0` (or width:100%), `top:100%`, z-index above content below modals; centred inner container; 3–5 columns, 24–32px gap; ≤5 columns; ≤10 links/column; 1–2 promo images (2:3 or square, right-aligned, caption/CTA); height <600px.
**Behaviour:** stays open while hovering trigger OR panel; close debounce 200–300ms; fade 200–300ms; no gap (slight overlap) to stop flicker; click toggle alternative; Escape closes; Tab through links. Position against the navbar, never the trigger.
**A11y:** `role="navigation"` on panel; `aria-expanded`/`aria-controls` on trigger.

## 3. Cart popup / mini-cart
**Variants:** dropdown 280–320px (no backdrop) or drawer 320–400px desktop / 80–95% mobile. Opens on cart-icon click; auto-open after add.
**Content (CRITICAL):** every line shows variant details ("Size: Large, Color: Black"), thumbnail 60–80px, title ≤2 lines, qty +/−, unit + line totals, remove X.
**States:** skeleton on open; qty change = spinner + disabled + 300–500ms debounce; "Adding…"; empty ("Your cart is empty" + Continue Shopping); OOS locks qty increase; errors keep the popup open; revert optimistic updates.
**Footer:** sticky subtotal + Checkout (primary) + View Cart (secondary); full-width 44–48px (48–52px mobile); optional free-shipping progress.
**A11y/adapter:** `role="dialog" aria-modal="true"`, focus trap, Escape, return focus, polite announcements, 44×44px close; cart_id in localStorage; clear cart state after checkout (stale "phantom cart" bug); animations 250–350ms.

## 4. Country / region selector
**Patterns:** header dropdown (most common), footer, or first-visit modal; inline banner alternative. Mobile: full-screen modal/bottom sheet, 48px targets.
**Content:** flag + country name + currency code; searchable; popular first; grouped regions for 100+.
**Data (adapter):** fetch countries/regions on load; persist `region_id`/`country_code`; Medusa: map country→region, pass `region_id` to cart/product queries.
**Detection:** server-side IP geo → localStorage → `navigator.language` → primary market; never block browsing; prompt before checkout.
**A11y/agent:** labelled trigger, Tab/Enter/arrows, announce changes; never IP-redirect `/` to a locale path; serve a default region at `/` with visible selector + `hreflang`.

## 5. Breadcrumbs
**Variants:** full desktop trail; mobile back link "← Category" or "Home … Current".
**Markup:** `<nav aria-label="Breadcrumb"><ol><li>`; CSS-generated separators outside names; current item plain text + `aria-current="page"`; ancestors links.
**Content:** full path from Home; max 5–6 levels; labels 20–30 chars; match URL hierarchy/nav labels; multi-category products use the canonical category.
**SEO:** BreadcrumbList JSON-LD (position/name/url), server-rendered (adapter). Avoid on homepage, checkout, search.

## 6. Search
**Placement:** desktop navbar 300–500px, always visible, never in hamburger. Mobile: 44×44px icon → full-screen modal (back 44×44px, 48px input, auto-focus, `type="search"`).
**Autocomplete:** trigger at 2–3 chars, debounce 300ms; 5–10 suggestions with 40–60px image, title, price; section headers; "View all results for [query]"; recent 3–5 (localStorage) + popular 5–10 (backend) on focus.
**Results:** "Search Results for '[query]'" + count; listing grid 1–4 cols; sort defaults to Relevance.
**States:** "No results for '[query]'" + spelling/broader hints + Browse All; loading = 6–8 card skeletons, min 300ms.
**A11y/agent:** `role="search"`; real GET form (`<form role="search" method="get" action="/search"><input name="q">`) server-rendered; instant search enhances, never replaces; WebSite+SearchAction JSON-LD; arrow keys (adapter).

## 7. Product reviews
**Summary:** "★★★★★ 4.5 out of 5", "Based on 127 reviews", stars 24–32px; 5→1 distribution bars with count + percent, clickable to filter; keep negatives visible (4.2–4.5 reads as trustworthy).
**List:** stars 16–20px, text truncated 200–300 chars + "Read more", first name + initial, date, Verified Purchase badge, helpful votes "Yes (24)/No (2)", indented store reply, customer photos 3–4 at 60–80px.
**Controls:** sort Most Recent (default)/Most Helpful/Highest/Lowest; filter rating/verified/photos/recent 30d–6mo; "Showing 24 of 127 reviews"; pagination or Load more.
**Form/empty:** rating required, text 50–500 chars + counter, name if guest; optional title, 2–5 images, recommend Y/N; success or "pending approval"; "No reviews yet / Be the first to review" + prominent CTA, never 0-star.
**SEO/mobile:** AggregateRating JSON-LD, real reviews only; single column, 44px votes, filter bottom sheet, full-screen sort, Load more.

## 8. Hero
**Variants:** full-width banner (overlay); split 50/50 or 60/40 (no text-on-image); minimal; video (<5MB, muted, loop, poster, play/pause); product showcase (2–4 products).
**Content:** headline 5–10 words, subtext ≤10–20 words, one action CTA ≥48px, high contrast; image <500KB desktop / <300KB mobile, responsive crops.
**Carousel:** max 3–4 slides, auto-rotate 5–7s, pause on hover/focus, manual arrows + dots; slide 1 carries important content.
**Perf/mobile/a11y:** preload hero (LCP <2.5s), set dimensions (CLS <0.1), never lazy-load it; portrait 2:3–3:4, text centre/bottom, stack splits, 48px CTA, swipe; labelled keyboard-operable controls.

## 9. Popups / marketing overlays
**Types:** first-purchase discount, newsletter, exit-intent (desktop only), cart abandonment, promo announcement.
**Timing:** 30–60s (mobile 60s+) or 50% scroll or 2–3 products viewed; never 0s. Frequency: max 1/session, 30-day dismissal cooldown, never to signed-up users, never on cart/checkout; localStorage timestamps (adapter).
**A11y/mobile:** `role="dialog" aria-modal="true"`, focus trap, Escape/backdrop/X close (≥44×44px), email validation, loading + success states; ≤90% width on mobile, avoid full-screen (Google penalty), prefer sticky bottom bar/inline form.

## 10. Footer
**Layout:** 4–5 columns desktop (Shop, Customer Service, Company, Newsletter) + legal/payment row; single stacked column mobile; optional accordions, newsletter stays visible.
**Content:** dynamic top-level categories only (5–8, backend); contact email/phone; all five policy links sitewide (Returns, Shipping, Terms, Privacy, Contact); copyright with current year; payment icons 40–50px; ≤3–4 real trust badges.
**Newsletter:** input + Subscribe with value proposition ("Get 10% off your first order") + privacy note; inline desktop, stacked mobile, 48px input.
**A11y:** `<footer>`, nav `aria-label="Footer navigation"`, 44px targets, 8–12px spacing, 14–16px text, 4.5:1.

## 11. Product card
**Price:** sale price larger/bold/accent before struck-through original (smaller, gray); currency always; consistent decimals; "From $49"/"$49–$79" only when variants differ. Medusa: amount as-is, never ÷100.
**Add to cart:** 1–2 variants → add first; fashion sizes → require selection (redirect or desktop-only Quick View); 3+ option types → redirect. States: "Adding…" + disabled, optimistic count, success feedback, never navigate away, handle OOS/API errors.
**Badges:** max 1–2; priority Out of Stock (image overlay, disables ATC) > Sale/−20% (red, top-left) > New (top-left) > Low stock "Only 3 left" (orange).
**Markup/mobile:** `<article>`; lazy image + descriptive alt; title ≤2 lines; keyboard focus, Enter activates; max 2 columns mobile; ATC always visible (no hover-only); 44px buttons; images <400px.

## 12. Product slider
**Visible counts:** >1440px 5–6; 1024–1440px 4–5; 768–1024px 3–4; <768px 2 (or 1.5 as scroll hint).
**Controls:** arrows 40–48px, vertically centred, disabled at ends, hidden on mobile (swipe); dots 8–12px only if >12 items; scroll 300–400ms desktop / 200–300ms mobile; snap.
**Perf/rules:** lazy off-screen (IntersectionObserver), 8–10 initial, max 20–30 + "View All", images <300KB, 16–24px gaps; never auto-play product sliders; not for critical content, galleries, checkout, primary navigation.
**A11y:** `role="region"`, "Previous/Next products" labels, Tab through cards.

## 13. Product listing / collection
**Grid:** 4 cols >1440px; 3–4 at 1024–1440; 3 tablet 768–1024; 2 mobile <768. Gaps 16–24px desktop / 12–16px mobile.
**Filters:** desktop sidebar 250–320px, sticky, accordion groups, apply immediately, counts per option, gray out empties; mobile drawer (full or 80%) with badge, batch Apply + Clear All.
**Sort:** Featured (default), Price L/H, Newest, Best Selling, Top Rated; right-aligned dropdown; sorting never clears filters.
**URL state:** `/products?category=…&price=0-50&order=-created_at&page=2`; shareable; back/forward restores.
**Results/empty:** "Showing 1–24 of 156 products"; removable pills + Clear all; updates <1s; no products → "Check back soon" + Browse all; over-filtered → "No products match your filters" + prominent Clear All.
**Pagination:** pagination (SEO/B2B) | Load more ("Load 24 More Products") | infinite scroll (mobile) — keep real pagination URLs; restore scroll on back.
**Perf/adapter:** lazy images; 12–24 initial; products/filters/counts/region pricing backend.

## 14. Product detail (gallery + purchase panel)
**Layout:** desktop 50–60% media / 40–50% info, optional sticky info column; mobile stacked + sticky ATC bar.
**Price:** 28–36px bold; sale struck original + "Save 37%"; no variant → "From $X" (minimum variant price); selection updates price/stock/image without reload (adapter).
**Variants:** button group 2–8; dropdown 10+; swatches 40–48px, selected border; unavailable combos disabled; block ATC until selection ("Please select a size", scroll to control).
**Stock/ATC:** green in stock; "Only X left" ≤5 (orange); OOS = red, disable ATC, Notify me; pre-order = date + label. ATC: default → hover → loading → success (checkmark/toast/mini-cart) → disabled; optimistic count; stay on page.
**Below:** tabs desktop / accordion mobile (Description, Specs, Shipping, Reviews); trust signals + payment icons 40px near ATC; breadcrumbs; related rails.
**A11y/SEO:** `role="group"` + label per option set; ProductGroup JSON-LD + `?variant=id` URLs (server).

## 15. Cart page
**Layout:** two columns 60–70/30–40 desktop, summary sticky 300–400px; mobile single column + sticky checkout bar (Total + Checkout).
**Lines:** variant details REQUIRED; thumbnail 80–120px desktop / 60–80px mobile; qty 40–44px, min 1, max stock, manual entry, auto-update (no Update Cart button), 300–500ms debounce, "Only X available" near the line; remove + undo toast.
**Summary:** Subtotal (n items), shipping ("Calculated at checkout"/free), tax, bold Total; "You saved $20.00"; free-shipping progress.
**Promo/checkout:** input 200–280px (full-width mobile), Apply, auto-uppercase; success "Code applied: WELCOME10" + discount line + Remove; errors keep input; Checkout 48–56px full-width, disabled when empty/error.
**Empty:** icon + "Your cart is empty" + Continue Shopping + popular categories/recently viewed.
**A11y/adapter:** aria-live totals, labelled qty controls; cart fetch, cart_id localStorage, TanStack `staleTime` 30–60s.

## 16. Checkout
**Structure:** single page (<15 fields, <$50 AOV) | multi-step (complex/high-value) | hybrid (desktop scroll + mobile accordion); one component per step: Shipping → Delivery → Payment → Review.
**Guest/address:** guest checkout prominent if supported; email first; "Returning customer? Log in"; email/name/address/city/state+zip/country required, phone optional; billing "Same as shipping" default-checked; country list limited to the cart's region (Medusa); autocomplete attrs + `inputMode`; single column mobile, 44–48px inputs.
**Shipping:** fetched AFTER the address; radios with cost + estimate; totals update live; split shipments per profile (Medusa v2.16+).
**Payment:** fetched from backend, user MUST select (never hardcode/skip); map provider IDs to names; tokenize, never raw cards; wallets prominent on mobile; init session after selection (adapter).
**Review/mobile:** items, addresses, method, payment, totals; per-section Edit; Terms checkbox; Place Order 48–56px with total + loading; collapsible summary; sticky Place Order; validate on blur, scroll to first error, keep data on decline.
**After order (adapter):** clear global cart, `localStorage.removeItem('cart_id')`, invalidate cart queries, redirect to `/order-confirmation/[id]`; async payments show "payment pending", never gate on synchronous success.

## 17. Order confirmation
**Success:** heading 32–48px, green check, reassuring subtext, live region announcing success; order number 24–32px, selectable + copy button.
**Order:** items (image 60–80px, title, variant, qty, price) → summary (subtotal, shipping+method, tax, discount, bold total) → shipping address → billing ("same as shipping") → payment (last 4 only) → "What's Next" timeline → CTAs: Continue Shopping (primary), Print receipt, Contact support, guest Create account (prefilled email).
**Mobile/adapter:** single column, full-width buttons 48–56px, 16px gaps, tap-to-copy; fetch order by ID, never mock; pending state.

## 18. Account
**Dashboard:** welcome + 3–5 recent orders + quick actions; Reorder checks stock, reports "5 items added"/"3 of 5 added — 2 unavailable", stays on page.
**Order cards:** number, date, colour-coded status (Processing yellow/orange, Shipped blue, Delivered green, Cancelled gray/red), total, 2–3 thumbnails; actions Track/Details/Reorder/Invoice; date+status filters; search; 10–20/page or Load more.
**Order detail:** timeline (placed → processing → shipped → out for delivery → delivered), tracking link, totals, addresses, last-4 payment, invoice, returns if supported.
**Addresses:** list + Default badge; edit/delete/set default; one default shipping + billing; format validation.
**Profile/security/email:** name/email + verification + resend; password change (8+ chars); transactional (kept on) vs marketing vs newsletter opt-outs, Save.
**Nav/mobile/a11y:** sidebar (6+ sections) / tabs (4–6) / mobile hub cards (Dashboard→Orders→Addresses→Payment→Profile→Security→Email→Logout); 48px inputs/targets, keyboards + autofill, nav labels, status announcements.

## 19. Wishlist
**Gate:** only ship if backend supports it (Medusa needs the plugin); login required — no localStorage-only; guest click → login prompt (bottom sheet mobile).
**Button:** heart 24–32px cards / 32–40px PDP, top-right of image, 16px inset, always visible; outline → filled (red/brand); `aria-pressed`; optimistic + revert; 44px mobile.
**Nav/page:** heart between search and cart with count badge; page = heading + count, product-card grid with current price, saved variant, stock status; Add to Cart does NOT remove; remove X; empty "Your wishlist is empty" + Start Shopping; OOS → disabled ATC + Notify me.

## 20. Promotions
**Sale pricing:** struck original (muted, smaller) + bold sale price first; badges 48–64px desktop / 40–48px mobile, top corner ("Sale"/"30% Off"); savings in summary ("Total savings: $45").
**Promo codes:** as §15 (success/error, don't clear input, applied-code line + Remove).
**Free shipping:** "Add $25.00 more for FREE SHIPPING" + live progress bar, green + confirmation when met.
**Banners/countdowns:** top strip 48–64px (mobile 40–48px, dismissible) above navbar, short message + CTA; countdowns with real server-side timing only, auto-hide at expiry, mobile copy "Ends in 14 hours"; never fabricate urgency; promotion data backend (adapter).

## 21. Cross-cutting mobile rules
44×44px min targets (8–16px spacing); inputs ≥48px and ≥16px font (prevents iOS zoom); `env(safe-area-inset-bottom)` on sticky ATC/checkout bars and bottom sheets (iOS indicator ~34px), top inset for sticky headers; mobile-first min-width CSS. Sticky cart always; sticky ATC/checkout bars appear after the fold; swipeable galleries; filter drawer batch-apply; collapsible order summary. No hover-only affordances. Images <500KB mobile; LCP <2.5s, CLS <0.1, INP <200ms; test on real devices.

## 22. Agent-facing markup rules
Price, availability, name server-rendered as text; Product JSON-LD matching the visible price; ProductGroup for variants; return/shipping structured data. Add-to-cart = `<form method="post" action="/cart/add">` + hidden variant/qty + real `<button type="submit">`; disabled + "Sold out" when OOS; variants as native radios/selects (or `role="radiogroup"` + `aria-checked`). GET `/search?q=` results + `role="search"` form; ≥95% controls named; one `<h1>`/`<main>`; `lang`; alt on every image; all five policy links sitewide; no CAPTCHA on home/PDP/cart; robots.txt 200 + sitemap; real 404s; TTFB <800ms, HTML <1MB.

---

# Vault audit — the 45 existing components

**actions** — `button` **keep** (add ATC success/checkmark note; map 48–56px checkout/ATC heights to `lg`/`block`). `icon-button` **keep** (badge rules: hidden at 0, cap "99+", count in accessible name). `link` **keep** (mobile back-link usage).

**commerce** — `cart-item` **keep** ("Only X available" cap error, OOS quantity lock, debounce note). `delivery-promise` **keep**. `price` **keep** ("From $X = min variant price" rule + fixed-decimal formatting). `product-card` **extend** — badge priority (OOS > Sale > New > Low stock, max 1–2), low-stock recipe, "Adding…" quick-add guidance, 2-column mobile ceiling. `quantity-selector` **keep** (40–44px height, min 1 / remove-at-zero). `rating` **extend** — clickable histogram filtering, star-size scale (24–32px summary / 16–20px card). `variant-picker` **extend** — `dropdown` variant 10+ options, "combination not available" state, Notify-me path.

**content** — `accordion`, `avatar`, `badge` (add count mode "99+"), `card`, `divider`, `icon`, `image` (lazy-load + dimensions; hero must not lazy-load), `list`, `stat`, `table` all **keep**.

**feedback** — `alert` **keep** (checkout error summary). `empty-state` **keep** (distinct no-results vs empty-cart vs empty-wishlist copy). `progress` **keep** (free-shipping copy + unlocked success). `skeleton` **extend** — grid count 6–8, min 300ms display. `toast` **keep** (5s undo for cart removal).

**forms** — `checkbox`, `date-input`, `field`, `file-input`, `radio`, `range`, `select`, `switch`, `textarea` **keep**. `search-input` **extend** — combobox semantics (aria-expanded, listbox/option, activedescendant), GET form emphasis, recent/popular searches, full-screen mobile modal, 48px mobile height. `text-input` **keep** (add autocomplete/inputMode table, 48px/16px mobile rule).

**navigation** — `breadcrumbs` **extend** — mobile back-link pattern, JSON-LD adapter note, 20–30-char truncation, 5–6-level max. `disclosure-nav` **keep**. `header` **extend** — "99+" cap, aria-live count, wishlist icon, account signed-in/out slots, country-selector entry, promo-banner slot, drawer + mini-cart composition. `pagination` **extend** — Load-more/infinite-scroll guidance, results-count copy, SEO pagination URLs. `stepper`, `tabs` **keep**.

**overlays** — `dialog` **keep** (popup frequency is adapter). `drawer` **extend** — safe-area inset for bottom drawers, width guidance (cart 320–400px / 80–95% mobile; filters 80%), swipe-to-close. `tooltip` **keep**.

**Missing at vault level:** country/region selector; megamenu; mini-cart popup composite; product slider; review list + sort/filter + submission composite; promo top banner; countdown timer; sticky mobile ATC / checkout bar recipes; search autocomplete overlay + results header; notify-me form; wishlist page composite.
