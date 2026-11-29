# WhatsApp Agent Premium

Premium store dashboard and read-only evidence feed for the separate Python Premium service (`tier: premium`). It requires [`whatsapp-engine`](../whatsapp-engine/README.md) for the Meta connection, inbox, opt-out and queue, and conflicts with the one-time `whatsapp-automation` chatbot. While enabled it owns marketing outreach through the engine filter `agency_whatsapp_marketing_outreach_owner`.
Read [connection and activation](../../docs/whatsapp-agent-premium.md) before enabling a real client. Credentials stay on the server; copying this code does not deploy the service, install cron, approve templates or send messages.

## Navigate the feature

| File | Responsibility |
| --- | --- |
| [premium-admin-dashboard.php](src/premium-admin-dashboard.php) | Render escaped, nonce-protected administrator forms and readable results. |
| [premium-operation-request-factory.php](src/premium-operation-request-factory.php) | Build fixed tenant API operations from registered labelled fields. |
| [premium-store-evidence-feed.php](src/premium-store-evidence-feed.php) | Export paginated runtime evidence and optional WooCommerce CRUD records through read-only interfaces. |
| [premium-wordpress-plugin.php](src/premium-wordpress-plugin.php) | Composition factory, authenticated feed registration, administrator actions and local inbox coordination. |
| [tenant-bound-premium-api-client.php](src/tenant-bound-premium-api-client.php) | Validate server connection settings and send bounded non-redirecting API requests. |

The operation catalog is shared with the other boilerplate and the Python service. Add fields/operations in all three copies, then test the authenticated request and feed normalization. New business reasoning stays in Python behind its factories.
