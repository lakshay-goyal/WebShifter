"""JSON, Markdown and editable templates remain accessible without agency servers."""

import json
from hashlib import sha256
from pathlib import Path

from ..feature_services.editable_pin_template_rendering_service import (
    EditablePinTemplateRenderingService,
)


class PortableGrowthReportWriter:
    def __init__(self, report_directory: Path, brand_name: str, template_renderer=None):
        self._directory = report_directory
        self._brand_name = brand_name
        self._templates = template_renderer or EditablePinTemplateRenderingService()

    def write_growth_report(self, tenant_id: str, report: dict) -> str:
        if not tenant_id.replace("-", "").replace("_", "").isalnum():
            raise ValueError("Invalid report tenant identity")
        payload = json.dumps(report, indent=2, ensure_ascii=False, sort_keys=True)
        report_id = sha256(payload.encode()).hexdigest()[:20]
        target = self._directory / tenant_id / report_id
        target.mkdir(parents=True, exist_ok=True)
        (target / "growth-report.json").write_text(payload)
        lines = [
            f"# {self._brand_name}: Pinterest {report['cadence']} review",
            "",
            f"Window: {report['period_start']} through {report['period_end']} (exclusive)",
            "",
            "## Measurements",
            "",
            "```json",
            json.dumps(report["metrics"], indent=2),
            "```",
            "",
            "## Readiness and catalog findings",
            "",
            "```json",
            json.dumps(report["catalog_findings"], indent=2),
            "```",
            "",
            "## Landing-page review opportunities",
            "",
            "```json",
            json.dumps(report.get("landing_page_opportunities", []), indent=2),
            "```",
            "",
            "## Content and seasonal plan",
            "",
            "```json",
            json.dumps(report.get("content_plan", {}), indent=2),
            "```",
            "",
            "## Optional paid-growth proposal",
            "",
            "```json",
            json.dumps(report.get("paid_growth_proposal", {}), indent=2),
            "```",
            "",
            "## Recommendations",
            "",
            "```json",
            json.dumps(report["growth_recommendations"], indent=2),
            "```",
            "",
            "## Additional configured review features",
            "",
            "```json",
            json.dumps(report.get("additional_feature_results", {}), indent=2),
            "```",
            "",
            "Pin drafts require individual review and explicit approval. SVGs are editable layout templates referencing merchant photographs, not newly synthesized images. No account/store integration was installed by this report.",
        ]
        (target / "growth-report.md").write_text("\n".join(lines))
        from ..domain_models.pin_publication_models import PinContentDraft

        for data in report["pin_drafts"]:
            draft = PinContentDraft.model_validate(data)
            (target / f"{draft.draft_id}.svg").write_text(
                self._templates.render_branded_vertical_template(draft, self._brand_name)
            )
        return str(target)
