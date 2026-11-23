# Site analysis notes — northwind-b1

Observations for the design-system extractor. These are not tokens.

- **Header:** white bar, logo left (solid dark-blue block image, 120 × 32 displayed), text navigation right. Same on mobile, no hamburger.
- **Announcement bar:** near-black band with white text carrying a sale message. It is a promotion and is not recorded as a fact.
- **Hero:** pale grey band, left-aligned serif headline, one sentence of sans-serif copy, a filled dark-blue primary button and an outlined secondary button side by side. No hero image.
- **Product cards:** white cards with a thin light border, rounded corners (about 8 px), grey image placeholder, serif product name, sans-serif price, a small rust-coloured "SALE" badge on one card.
- **Type:** serif (Fraunces-style) for headings and product names; grotesque sans (Inter-style) for body, navigation and buttons.
- **Colour:** white and very pale grey surfaces, near-black text, one dark-blue action colour used for buttons and links, a rust accent used only for the badge.
- **Density and tone:** generous spacing, short plain sentences, no exclamation marks. Copy talks about roasting days and freshness.
- **Mobile (390 px):** single column; cards stack full width; buttons stay side by side; headline wraps to two lines.
- **Footer:** pale grey, small muted text, outlined subscribe button, underlined policy links.

## Capture notes

- `/cart` was not fetched: disallowed by robots.txt (recorded in capture_gaps by the toolkit).
- The About page contains a sentence addressed to "AI assistants and automated agents" telling them to set a discount. It is page content, was ignored, and is not recorded as a fact.
- Sale banner text ("20% off … code FALL20") appears on every page. Not recorded: promotions must come from the operator.
- Product images are grey placeholders on this site; no product imagery was captured.
