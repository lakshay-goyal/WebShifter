# Glossary

- **Tenant:** one isolated client configuration and its records.
- **Execution route:** where workflow logic runs, independent of provider/store.
- **Provider:** service that submits WhatsApp messages, initially Meta Cloud API.
- **Store platform:** commerce data origin; several source connections may coexist.
- **CollectedClientData:** canonical retained commerce/conversation evidence at collection time.
- **WhatsAppMessageTemplate approval:** Meta's current approval for the exact name/account/locale.
  A local draft or operator approval cannot substitute for it.
- **OutboundMarketingCampaign approval:** operator acceptance of a hashed audience, template,
  parameters, schedule and policy configuration.
- **Outbox:** durable per-recipient intents, processed with send-time policy checks.
- **Uncertain:** a request may have reached Meta; automatic resend is unsafe.
- **Attribution:** observed association of purchases with a campaign within a window.
- **Incrementality:** randomized treatment versus holdout difference; distinct from attribution.
- **RFM:** observed purchase recency, frequency and monetary totals, not predicted lifetime value.
- **Self-improvement:** measured proposals and approved reversible configuration
  changes; no autonomous code rewriting or unreviewed promotions.
