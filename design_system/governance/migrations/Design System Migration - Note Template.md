# Migration note template

[Release process](../Releases%20and%20Client%20Upgrades%20-%20Guide.md)

Record from/to version, affected IDs, token or anatomy changes, reason, exact old/new usage, dependency changes, local conflict risks, required platform work, verification and rollback.

For each client adoption, compare base source, new source and local customized source. Preserve intentional local differences or explicitly replace them with a reviewed equivalent. Update the client manifest only after acceptance.

No migration is required for the initial 0.1.0 release.
