from datetime import UTC, datetime, timedelta

from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.performance_report_records import PerformanceAnalysis
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.sqlite_tenant_repository import (
    SqliteTenantRecordRepository,
)
from whatsapp_agent_premium.reporting.report_file_publishing import PerformanceReportFilePublisher
from whatsapp_agent_premium.reporting.scheduled_performance_review import (
    ScheduledPerformanceReviewWorkflow,
)

NOW = datetime(2026, 11, 22, 6, tzinfo=UTC)


class Source:
    def collect_client_data(self, tenant_id, window):
        return CollectedClientData(tenant_id=tenant_id, collected_at=NOW)


class PerformanceMetricsCalculator:
    def calculate_performance_metrics(self, snapshot, window):
        return PerformanceAnalysis(
            metrics={"orders": 0, "read_rate": None}, caveats=["No read receipts"]
        )


class PerformanceReviewGenerator:
    def generate_performance_review(self, analysis, cadence):
        raise AssertionError("daily or inactive run must not call OpenAI")


def test_daily_graph_publishes_report_once_without_ai(tmp_path):
    repo = SqliteTenantRecordRepository(tmp_path / "db.sqlite")
    tenant = ClientTenantSettings(
        id="demo", name="Demo", sources=[{"kind": "json"}], reasoner="openai"
    )
    graph = ScheduledPerformanceReviewWorkflow(
        tenant,
        Source(),
        PerformanceMetricsCalculator(),
        PerformanceReviewGenerator(),
        repo,
        PerformanceReportFilePublisher(tmp_path / "reports"),
        AuditLoggingAndTracingService(repo),
    )
    window = TimeWindow(start=NOW - timedelta(days=1), end=NOW)
    report = graph.run_scheduled_performance_review("daily", window, NOW)
    assert report.analysis.metrics["read_rate"] is None
    assert (tmp_path / "reports" / "demo" / f"{report.id}.md").exists()
    assert graph.run_scheduled_performance_review("daily", window, NOW).id == report.id
    assert len(repo.list_tenant_records("demo", "report")) == 1


def test_daily_factory_does_not_require_openai_credential(tmp_path, monkeypatch):
    import json

    from whatsapp_agent_premium.application.application_factory import (
        ClientAutomationApplicationFactory,
    )
    from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings

    monkeypatch.delenv("UNCONFIGURED_MODEL_KEY", raising=False)
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps({"tenant_id": "demo", "collected_at": NOW.isoformat()}))
    config = PremiumApplicationSettings(
        database_path=str(tmp_path / "db.sqlite"),
        output_dir=str(tmp_path / "reports"),
        tenants=[
            {
                "id": "demo",
                "name": "Demo",
                "reasoner": "openai",
                "openai_key_env": "UNCONFIGURED_MODEL_KEY",
                "sources": [{"kind": "json", "options": {"path": str(path)}}],
            }
        ],
    )
    runtime = ClientAutomationApplicationFactory(config).build_client_automation_service("demo")
    report = runtime.generate_client_performance_report(
        "daily", TimeWindow(start=NOW - timedelta(days=1), end=NOW), NOW
    )
    assert report.cadence == "daily"
    assert runtime.repository.list_tenant_records("demo", "ai_usage") == []
