# Admin business features

`routes/` binds framework URLs. These feature folders own the implementations.

| Feature | Owns | Start here |
| --- | --- | --- |
| Plugin dashboard | Shared navigation, plugin library and shop-scoped workspace registration | [Dashboard guide](../../../../docs/plugin-dashboard.md) |
| Email marketing | Draft templates/design, sender settings, sequence compilation and email sending | [Email feature guide](email-marketing/README.md) |
| WhatsApp support | Chatbot graph, provider connection, inbox, queues and consented template campaigns | [WhatsApp feature guide](whatsapp-support/README.md) |
| Marketing history | Email snapshots/events, incoming queries, customer linking, reports, retention and Shopify summaries | [History feature guide](marketing-history/README.md) |

Cross-feature code imports the specific responsibility it needs. Browser editor code stays separate from server-only credentials and persistence. Read [the naming guide](../../../../docs/code-organization-and-naming.md).

[WhatsApp Agent Premium](whatsapp-agent-premium/README.md) connects recurring performance reviews and approved outreach to the separate Python service.
