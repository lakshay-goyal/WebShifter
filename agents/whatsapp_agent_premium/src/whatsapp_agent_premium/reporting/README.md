# Reporting

Calculate performance, generate scheduled reviews and produce report documents.

[Project walkthrough](../../../START_HERE.md) · [Complete code map](../../../docs/CODE_MAP.md)

## Files

- [crm_webhook_delivery.py](crm_webhook_delivery.py): `CrmWebhookReportDeliveryClient`.
- [offline_performance_review.py](offline_performance_review.py): `OfflinePerformanceReviewGenerator`.
- [openai_performance_review.py](openai_performance_review.py): `OpenAIImprovementRecommendationOutput`, `OpenAIPerformanceReviewOutput`, `OpenAIPerformanceReviewGenerator`.
- [performance_metric_calculations.py](performance_metric_calculations.py): `WhatsAppPerformanceMetricsCalculator`.
- [report_document_rendering.py](report_document_rendering.py): `PerformanceReportDocumentRenderer`.
- [report_file_publishing.py](report_file_publishing.py): `PerformanceReportFilePublisher`.
- [scheduled_performance_review.py](scheduled_performance_review.py): `PerformanceReviewWorkflowState`, `ScheduledPerformanceReviewWorkflow`.

Keep new files and classes specific to this responsibility. See the project naming guide.
