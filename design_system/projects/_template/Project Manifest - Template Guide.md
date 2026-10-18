# Project manifest template

[Projects](../Project%20Adoption%20-%20Overview.md) · [client-project.manifest.json](client-project.manifest.json) · [Export tool](../../registry/Component%20Source%20Distribution%20-%20Guide.md)

Copy this folder into the client project and replace example fields. Pin the design-system version and exact platform surface. Set a platform-vault path meaningful in the agent’s workspace plus focused note paths. Record the client’s approved theme file, selected components/patterns, local customizations and acceptance evidence.

The exporter uses `designSystemVersion` and the selected `components`/`patterns`/`layouts`/`templates` IDs, resolving dependencies automatically. Other fields guide agents and human maintenance; they do not install platform APIs. Keep generated source hashes alongside the project’s export manifest.

Do not put credentials, personal client information or production tokens in this central template. `platformVersion` and external-vault paths must be filled before actual integration.
