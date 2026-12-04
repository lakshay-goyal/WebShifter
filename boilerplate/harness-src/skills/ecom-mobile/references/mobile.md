# Responsive and native surface checks

Responsive web is a baseline requirement for every page, selected embedded control and interactive state. Native mobile is a separate deliverable when the PRD requests it.

## Web

Test representative narrow phone, wider phone/tablet and desktop viewports plus content-driven breakpoints. Check overflow, touch targets, zoom/text scaling, keyboard focus, menus/dialogs, product media, variant selection, cart and checkout launch. Include empty, loading, errors and long translated labels. Use real product imagery and verify mobile image transfer/performance. Save screenshots tied to exact source/input versions. Do not define a passing mobile result from viewport width alone.

## Native

<!-- platform:shopify -->
Read installed Expo/React Native/Checkout Kit versions and matching official docs before changes. The current starter has App.tsx, not an established Expo Router screen tree. Follow the app instructions and create an explicit routing migration when needed.
<!-- /platform -->
<!-- platform:wordpress -->
This WordPress baseline ships no native app. When the PRD selects one, record the chosen stack (a mobile builder/plugin chosen via ecom-marketplace, or a separate React Native/Expo or native project) with its installed versions, and read the matching official docs before changes. Keep it in its own app folder with its own instructions; do not grow it inside the theme or a service module.
<!-- /platform -->

<!-- platform:shopify -->
Use public Storefront APIs in the client, verified server boundaries for privileged operations, and appropriate secure token storage for selected account flows. Share pure commerce logic and admin-owned published content/settings; do not bundle client branding/assets that must be editable without an app release. Cache versioned public configuration with expiry and safe fallback; validate image/fonts/settings support per platform. Platform-required app identity/signing values may require a binary release and must be documented as deployment configuration, not falsely promised as merchant-editable content.
<!-- /platform -->
<!-- platform:wordpress -->
Use the public WooCommerce Store API and public WordPress REST routes in the client; keep `/wc/v3`, application passwords and consumer keys behind a verified server boundary; use appropriate secure token storage for selected account flows. Share pure commerce logic and admin-owned published content/settings; do not bundle client branding/assets that must be editable without an app release. Cache versioned public configuration with expiry and safe fallback; validate image/fonts/settings support per platform. Platform-required app identity/signing values may require a binary release and must be documented as deployment configuration, not falsely promised as merchant-editable content.
<!-- /platform -->

Test supported iOS/Android targets on representative devices/emulators, native checkout, auth/deep links, back behavior, network failures and required push/offline behavior. Native modules may require a development build. Record signing/store-account access, distribution, privacy declarations and release procedures as separate tasks. Do not submit apps or incur build/subscription charges outside authorized scope. A responsive browser preview does not satisfy native acceptance.
