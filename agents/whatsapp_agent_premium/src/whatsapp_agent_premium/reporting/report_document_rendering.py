"""Report document rendering."""

from __future__ import annotations

import json
from html import escape

from whatsapp_agent_premium.data_models.performance_report_records import ClientPerformanceReport


class PerformanceReportDocumentRenderer:
    def render_performance_report_markdown(self, report: ClientPerformanceReport) -> str:
        """Render the observed metrics, alerts, recommendations and limitations as Markdown."""
        lines = [
            f"# WhatsApp {report.cadence.title()} Review",
            f"Tenant: {report.tenant_id}",
            f"Period: {report.window.start.isoformat()} to {report.window.end.isoformat()} (end excluded)",
            "",
            report.review.summary,
            "",
            "## Observed performance",
            "",
            "| Metric | Value |",
            "|---|---|",
        ]
        for key, value in report.analysis.metrics.items():
            shown = "Unavailable" if value is None else json.dumps(value, default=str)
            lines.append(f"| {key.replace('|', '/')} | {shown.replace('|', '/')} |")
        lines += ["", "## Alerts", ""] + [f"- {a}" for a in report.analysis.alerts]
        lines += ["", "## Improvement plan", ""]
        for rec in report.review.recommendations:
            lines += [
                f"### {rec.title}",
                "",
                rec.action,
                f"Evidence: {'; '.join(rec.evidence)}",
                f"Owner: {rec.owner}. Metric: {rec.metric}. Success: {rec.success_rule}.",
                f"Approval required: {rec.requires_approval}.",
                "",
            ]
        caveats = list(
            dict.fromkeys(report.analysis.caveats + report.review.caveats + report.source_warnings)
        )
        lines += ["## Data and interpretation limits", ""] + [f"- {c}" for c in caveats]
        return "\n".join(lines) + "\n"

    def render_performance_report_html(self, report: ClientPerformanceReport) -> str:
        """Render the report as escaped, standalone HTML for local viewing."""
        return (
            '<!doctype html><html lang="en"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            "<title>WhatsApp performance review</title><style>"
            "body{max-width:1000px;margin:40px auto;padding:20px;background:#f5f8f7;"
            "color:#17382e;font:16px/1.6 system-ui}pre{white-space:pre-wrap;overflow-wrap:anywhere;"
            "padding:28px;background:white;border:1px solid #bdd6cc;border-radius:16px}"
            "</style><main><pre>"
            + escape(self.render_performance_report_markdown(report))
            + "</pre></main></html>"
        )
