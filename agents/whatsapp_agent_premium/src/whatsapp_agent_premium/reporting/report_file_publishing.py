"""Report file publishing."""

from __future__ import annotations

from pathlib import Path

from whatsapp_agent_premium.data_models.performance_report_records import ClientPerformanceReport
from whatsapp_agent_premium.reporting.report_document_rendering import (
    PerformanceReportDocumentRenderer,
)


class PerformanceReportFilePublisher:
    def __init__(self, output_dir: str | Path, renderer=None):
        self.output_dir = Path(output_dir)
        self.renderer = renderer or PerformanceReportDocumentRenderer()

    def publish_performance_report_files(self, report: ClientPerformanceReport) -> dict:
        """Atomically write JSON, Markdown and HTML report files and return their absolute paths."""
        target = self.output_dir / report.tenant_id
        target.mkdir(parents=True, exist_ok=True)
        documents = {
            "json": report.model_dump_json(indent=2),
            "md": self.renderer.render_performance_report_markdown(report),
            "html": self.renderer.render_performance_report_html(report),
        }
        paths = {}
        for extension, content in documents.items():
            path = target / f"{report.id}.{extension}"
            temporary = path.with_suffix(path.suffix + ".tmp")
            temporary.write_text(content)
            temporary.replace(path)
            paths[extension] = str(path.resolve())
        return paths
