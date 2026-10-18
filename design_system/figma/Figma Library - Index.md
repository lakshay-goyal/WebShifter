# Editable ecommerce library

[Open the parent Figma file](https://www.figma.com/design/AExtmMlUIINMerzAK8300z) · [Home](../Design%20System%20-%20Home.md)

One native Design file contains the maintained reference inventory. Open the parent link to browse components together; Obsidian can follow individual node links in `library.manifest.json`. A filesystem folder of HTML cannot import itself as a linked Figma library.

Code and token JSON remain authoritative. The Figma snapshot records the reference state, not every state required of a live application. Native controls are editable design representations, not executable forms. Inter substitutes for the web system-ui stack; this is a portable design reference, not a pixel-identical browser capture. 0.4.0 recaptured every component reference from the commerce variant galleries (deeper variants, sizes, tones and customization hooks); rerun `figma/import-library.js` to refresh the native specimens. Until then the existing Figma file still shows the 0.2.0 Button family. Product imagery uses the vault's illustrative asset. No payment/cart/backend behavior is embedded.

Local files: `library.manifest.json` maps catalog IDs to Figma nodes; `reference-snapshot.generated.json` records source appearance and hashes; `import-library.js` and `manifest.json` provide a local Figma development plugin for reconstructing the snapshot in an empty Design file. Regenerate the snapshot with `node tools/figma-snapshot.mjs` after building and starting the preview server. The plugin is a regeneration/import aid; it is not a .fig binary or a remote sync service. Open Figma's development plugin importer and choose `figma/manifest.json` to run it, or use the parent link for the already-created library.

The connected account is Starter: use separate single-mode token collections rather than relying on paid multi-mode switching. Web references support both brands and modes. Figma's initial visible state is agency-default/light; the local importer recreates the recorded snapshot. A different theme requires a fresh browser snapshot; no live Figma mode switcher is included. Do not claim changing web JSON updates an existing Figma file automatically.

Publishing as a team library depends on Figma plan permissions and is not performed. Local regeneration never overwrites copied client applications. Review changes and update node mappings after deliberately reconstructing designs.
