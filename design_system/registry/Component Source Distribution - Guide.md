# Source distribution

[Home](../Design%20System%20-%20Home.md) · [Generated registry](component-source-registry.generated.json)

This local registry lists IDs, dependency IDs and source paths. It is a simple agency format, **not** a published shadcn registry or a promise of CLI interoperability. The shadcn registry demonstrates file-based distribution across different project types; a compatible registry can be added later if it solves a real need. [Official registry introduction](https://ui.shadcn.com/docs/registry)

## Export a selected dependency closure

```sh
python3 tools/export.py --manifest projects/_template/client-project.manifest.json --out /tmp/ss-client-ui
```

The output directory must be new or empty. The tool checks the pinned version, resolves dependencies, writes one flattened CSS file, extracts HTML fragments from canonical examples, copies required interaction scripts and sample assets, and creates `adoption-manifest.json` with source hashes and token snapshot references. It does not deploy, install platform components or overwrite existing customized source.

Read the exported README. HTML fragments are reference anatomy with illustrative copy; replace sample IDs/URLs/data and map them into reusable native units. Initialize each script once, adapt mount/unmount lifecycle and avoid loading duplicate dialog/drawer initializers. Production data and actions remain platform responsibilities.

## Upgrade

Keep the previous export manifest and your customized implementation in version control. Compare source hashes and review old/base/new source changes. Adopt selected updates, run platform acceptance, then update the project record. Never replace local adaptations merely because a central filename matches.

Use [the release process](../governance/Releases%20and%20Client%20Upgrades%20-%20Guide.md) for version changes and migrations.

Preview without writing: `python3 tools/export.py --id product-page --mode summary`. `--mode graph` and `--mode selected-files` use the same resolver as exports; manifests can select templates too. Per-reference metadata is authoritative and the registry is generated. Use `tools/dependencies.py --id button --reverse` to inspect affected consumers.
