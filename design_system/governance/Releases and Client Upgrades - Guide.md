# Release centrally, adopt explicitly

[Governance](Design%20System%20Maintenance%20-%20Overview.md) · [Project template](../projects/_template/Project%20Manifest%20-%20Template%20Guide.md)

The central vault owns source decisions. A client project owns its copied/adapted implementation. Updating the vault does not update a deployed store. Use explicit releases and project adoption records so local changes remain reviewable.

## Version policy

Use major.minor.patch versions. During 0.x, minor versions may include breaking changes and must include migration notes; patch releases preserve contracts. After 1.0, breaking token names, anatomy, props or behavior require a major version. New compatible units/variants are minor; compatible fixes are patch. A visual token change still needs contrast and regression review.

## Release procedure

1. Review source changes, contracts, routers, metadata and dependency graph.
2. Build and validate, run relevant browser checks and record pending manual/platform acceptance.
3. Update `design-system.config.json`, `package.json` and lockfile versions plus changed reference versions/metadata; build generates the catalog, registry and discovery outputs. Documentation/tooling-only releases can retain individual visual/reference versions; record that distinction. Record migration guidance and changelog.
4. Create a release note with scope, source changes, verification and known limitations. Tag the reviewed revision in Git if this repository is under version control. No remote repository is created automatically.
5. Export selected project sources against that release and store source hashes in the client project.

## Adopt in a client project

Compare the previous source version, new central source and local customized implementation. Apply a three-way review rather than overwriting the project. Separate token updates, behavior fixes and structural changes so conflicts are understandable. Run project-specific acceptance and deploy through that project’s process.

Update the project’s manifest version, source hashes, changed local files and acceptance evidence. An intentional fork stays recorded. Urgent central fixes still require a tested project deployment.

## Rollback

Keep the previous project commit/export and release reference. Revert the project adoption through its normal deployment process if validation fails. Reverting the central vault alone does not roll back a live client application.
