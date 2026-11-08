# Start a client implementation

[Guides](Agent%20Workflows%20-%20Overview.md) · [Manifest template](../projects/_template/client-project.manifest.json)

1. Copy the project template into the client repository. Set platform, surface, version, locales, platform-vault notes and critical tasks. The sample manifest is an example, not a record of a real client.
2. Collect approved colors, font files/licenses, content and imagery. Use a system fallback until licensed fonts exist; do not silently load third-party font services.
3. Choose the nearest brand theme, then create the project’s own token patch. Adjust semantic roles before component CSS. Keep dark mode optional until it has been verified with actual assets.
4. Inventory screens and selected component/pattern IDs. Resolve dependencies and check existing project implementations before creating new ones.
5. Export or copy source with the version and source hashes. Build platform-native reusable units and verify them independently.
6. Record local overrides and design decisions. Include a reason and affected source file for each structural departure.
7. Assemble pages and verify complete flows. Keep adoption evidence with the client project, not personal client data in the central vault.

Prepare the two client deliverables separately: a curated presentation and a detailed implementation specification. See [presentation and implementation](Client%20Deliverables%20-%20Presentation%20and%20Implementation.md).

A brand theme can change font, color, radius, scale and rhythm. It cannot automatically turn a utilitarian grid into an editorial composition. Treat a different composition as a pattern variant with its own reading order and content requirements.

For a first real adoption, use a small vertical slice: collection → product → quantity/variant selection → cart. Connect it to the actual Shopify or WooCommerce data flow before expanding the library.
