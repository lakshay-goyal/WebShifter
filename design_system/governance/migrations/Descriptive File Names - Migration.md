# Descriptive file names migration

[Maintenance](../Design%20System%20Maintenance%20-%20Overview.md) · [Naming conventions](../File%20Naming%20-%20Vault%20Guide.md)

Generic note names have been replaced with unique subject-and-role names for Obsidian graph navigation. Component reference code, token files, platform examples and catalog artifacts now identify their purpose directly in their filenames. Folder hierarchy and component IDs remain stable.

The [machine-readable path mapping](descriptive-filenames.migration.json) records the 379 old-to-new paths, including 131 renamed Markdown notes. `AGENTS.md`, `README.md` and standard tool configuration filenames remain conventional. New naming and migration guides are additional notes.

All internal Markdown/HTML/CSS links and catalog metadata have been updated. Build, validation, export, preview and report tools use the new paths. Per-entry metadata is explicitly declared in `design-system.catalog.json`, so tools no longer infer generic metadata filenames.

For external bookmarks or another vault linking to the original paths, consult the mapping and update those references. This vault does not add duplicate notes under the old names because they would reintroduce ambiguous graph nodes. Existing deployed client applications are unaffected by renaming these central references; their future source adoption should use the updated catalog paths.
