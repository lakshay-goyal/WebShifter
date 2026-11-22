"""Client-readable reports and CRM exports from computed facts."""

from __future__ import annotations

import html
import json
from pathlib import Path

from .domain import Analysis, InsightBundle


class MarkdownReportRenderer:
    def render(self, analysis: Analysis, insights: InsightBundle) -> str:
        lines = [
            f"# Email performance: {analysis.tenant_id}",
            "",
            (
                f"Period: {analysis.period.start.isoformat()} to "
                f"{analysis.period.end.isoformat()} (end exclusive)"
            ),
            "",
            "## Executive summary",
            "",
            insights.summary,
            "",
            "## Performance and deliverability",
            "",
            "| Metric | Current | Previous |",
            "|---|---:|---:|",
        ]
        for key, value in analysis.metrics.items():
            if isinstance(value, (dict, list)):
                continue
            lines.append(
                f"| {key} | {self._value(value)} | "
                f"{self._value(analysis.previous_metrics.get(key))} |"
            )
        lines += ["", "## Campaign performance", ""]
        for campaign, metrics in analysis.campaigns.items():
            lines += [f"- {campaign}: {json.dumps(metrics, default=str)}"]
        lines += ["", "## Customer retention and segments", ""]
        for segment in analysis.segments:
            lines.append(
                f"- {segment.name}: {len(segment.customer_ids)} customers. {segment.description}"
            )
        lines += ["", "## Operational findings", ""]
        for finding in analysis.findings:
            lines.append(f"- **{finding.severity}: {finding.code}** — {finding.detail}")
        lines += ["", "## Evidence-backed hypotheses and next week's plan", ""]
        for item in insights.hypotheses:
            lines += [
                f"### {item.title}",
                "",
                f"Confidence: {item.confidence}. Owner: {item.owner}.",
                "",
                item.proposed_action,
                "",
                f"Measure: {item.primary_metric}. Success: {item.success_criterion}.",
                "",
                "Evidence: " + "; ".join(item.evidence),
                "",
            ]
        lines += [f"- {action}" for action in insights.next_actions]
        if insights.calendar:
            lines += ["", "## Campaign calendar", ""]
            lines += [f"- {json.dumps(entry)}" for entry in insights.calendar]
        lines += ["", "## Data limitations", ""]
        lines += [
            f"- {item}" for item in dict.fromkeys(analysis.limitations + insights.limitations)
        ]
        lines += [
            "",
            (
                f"Reasoner: {insights.model}. AI output is advisory; "
                "hypotheses do not establish causation."
            ),
            "",
        ]
        return "\n".join(lines)

    def _value(self, value: object) -> str:
        if value is None:
            return "unknown"
        return str(value).replace("|", "\\|").replace("\n", " ")


class FileReportPublisher:
    def __init__(self, directory: Path, renderer: MarkdownReportRenderer):
        self.directory = directory
        self.renderer = renderer

    def publish(
        self, report_id: str, analysis: Analysis, insights: InsightBundle
    ) -> dict[str, str]:
        directory = self.directory / analysis.tenant_id / report_id
        directory.mkdir(parents=True, exist_ok=True)
        markdown = self.renderer.render(analysis, insights)
        payload = {
            "analysis": analysis.model_dump(mode="json"),
            "insights": insights.model_dump(mode="json"),
        }
        (directory / "report.md").write_text(markdown)
        (directory / "report.json").write_text(json.dumps(payload, indent=2))
        # Static export can be embedded by an existing CRM without modifying its code here.
        (directory / "report.html").write_text(
            '<!doctype html><meta charset="utf-8"><title>Email performance</title>'
            '<main style="max-width:960px;margin:32px auto;font:16px system-ui">'
            '<pre style="white-space:pre-wrap">' + html.escape(markdown) + "</pre></main>"
        )
        return {
            "markdown": str(directory / "report.md"),
            "json": str(directory / "report.json"),
            "html": str(directory / "report.html"),
        }
