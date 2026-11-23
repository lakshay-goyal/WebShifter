# Client deliverables: presentation and implementation

[Guides](Agent%20Workflows%20-%20Overview.md) · [Project setup](Client%20Project%20Setup%20-%20Guide.md) · [Releases and upgrades](../governance/Releases%20and%20Client%20Upgrades%20-%20Guide.md)

Every client project produces two different artifacts. Mixing them creates the familiar failure where a client approves a polished homepage and later discovers that the loading, empty and error states were never designed.

## A. Client presentation

A curated, understandable deliverable for decision-makers:

- Chosen brand direction: palette, typography, imagery and sample components.
- Key high-fidelity pages on desktop and mobile.
- A clickable journey for discovery, product selection, cart and checkout handoff.
- The important states a shopper will actually see: loading, empty cart, no results, unavailable variant, failed payment or checkout interruption.
- Scope boundaries: what the platform controls, what the agency customizes and what remains a third-party surface.

Keep the presentation curated. The client does not need to review every variant, focus ring or skeleton before approving the direction. Those remain governed by the agency standards unless they materially change the shopper's experience or brand.

## B. Implementation specification

The detailed contract for the team and coding agents:

- Selected component, pattern and template IDs with their dependency closure.
- Token patch, theme, mode, density, fonts and asset licences.
- Component properties, state matrix, responsive behaviour and accessibility notes.
- Platform surface and version, adapter boundaries and local customizations.
- Acceptable content extremes: long titles, missing media, translated labels, currencies and discount combinations.
- Source hashes, design-system version, acceptance evidence and known deviations.

The project manifest and export already carry most of this. Keep it with the client project, not in the shared central vault.

## Approval sequence

1. **Discovery** — audience, business requirements, product types, positioning and journeys.
2. **Visual direction** — moodboard, typography, colour, photography and sample components.
3. **Structure** — sitemap, wireframes or low-fidelity layouts, homepage hierarchy, collection and product organisation.
4. **High fidelity** — final desktop and mobile views of the agreed pages.
5. **Experience** — prototype covering browse, add to cart, cart and checkout handoff, including critical exceptions.
6. **Development sign-off** — scope, platform surface, customizations, third-party limits and documented deviations.

Low-fidelity work is optional for proven layouts. Use it when hierarchy, navigation or a complex journey is still uncertain, then move to high fidelity with the approved structure. Do not recreate every page twice by default.

## Who owns each truth

| Information | Source of truth |
| --- | --- |
| UX and visual intent | Approved Figma direction and this vault's contracts |
| Shared token definitions | Version-controlled token JSON in this vault |
| Implemented component behaviour | Project code plus browser and assistive-technology tests |
| Product, pricing and business rules | The client's platform or application specification |
| Approved scope | Client sign-off record |
| Production appearance | The implemented application |

If design and code disagree, record the decision and the reason. Do not let the Figma snapshot imply that a platform checkout, cart API or authentication screen is implemented.

## Handoff checklist

- Version and source hashes pinned in the project manifest.
- Theme exported and loaded after system CSS; tenant root attributes present.
- Selected IDs and resolved closure recorded.
- Local overrides listed with a reason and affected file.
- Critical journeys and branches exercised against real platform data.
- Accessibility, responsive and content-extreme checks recorded with the platform surface and date.
- Known platform limits and unsupported deviations stated plainly.
- Presentation assets archived separately from the implementation specification.
