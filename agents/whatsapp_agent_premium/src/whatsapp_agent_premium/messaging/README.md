# Messaging

Authorize submissions, communicate with Meta and process signed provider evidence.

[Project walkthrough](../../../START_HERE.md) · [Complete code map](../../../docs/CODE_MAP.md)

## Files

- [event_ingestion_and_receipts.py](event_ingestion_and_receipts.py): `StoreAndWhatsAppEventIngestionService`.
- [marketing_template_drafting.py](marketing_template_drafting.py): `VerifiedProductTemplateDraftService`.
- [meta_cloud_message_delivery.py](meta_cloud_message_delivery.py): `MetaCloudWhatsAppDeliveryClient`.
- [meta_webhook_event_parsing.py](meta_webhook_event_parsing.py): `MetaWhatsAppWebhookEventParser`.
- [offline_message_delivery.py](offline_message_delivery.py): `OfflineWhatsAppDeliveryClient`.
- [send_permission_checks.py](send_permission_checks.py): `WhatsAppMarketingConsentValidator`, `ApprovedMarketingTemplateValidator`, `WhatsAppSendPermissionChecker`.
- [webhook_signature_verification.py](webhook_signature_verification.py): `WebhookSignatureVerifier`.

Keep new files and classes specific to this responsibility. See the project naming guide.
