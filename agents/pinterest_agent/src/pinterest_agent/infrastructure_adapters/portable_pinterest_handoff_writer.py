import csv
import json
from pathlib import Path

from pinterest_agent.domain_models.merchant_catalog_models import MerchantProfile
from pinterest_agent.domain_models.pinterest_launch_models import LaunchDeliverables
from pinterest_agent.ports.pinterest_launch_ports import EditablePinTemplateRenderer


class PortablePinterestHandoffWriter:
    def __init__(self, output_directory: Path, template_renderer: EditablePinTemplateRenderer):
        self.output_directory = output_directory
        self.template_renderer = template_renderer

    def write_handoff_bundle(self, merchant: MerchantProfile, result: LaunchDeliverables) -> str:
        root = self.output_directory / merchant.tenant_id
        root.mkdir(parents=True, exist_ok=True)
        (root / "templates").mkdir(exist_ok=True)
        (root / "launch-deliverables.json").write_text(result.model_dump_json(indent=2))
        (root / "board-plan.json").write_text(
            json.dumps([board.model_dump(mode="json") for board in result.boards], indent=2)
        )
        (root / "seasonal-calendar.json").write_text(json.dumps(result.seasonal_calendar, indent=2))
        with (root / "pin-drafts.csv").open("w", newline="") as handle:
            writer = csv.DictWriter(
                handle,
                fieldnames=[
                    "pin_id",
                    "product_id",
                    "title",
                    "description",
                    "alt_text",
                    "image_url",
                    "destination_url",
                    "board_id",
                    "creative_format",
                    "editable_template_path",
                ],
            )
            writer.writeheader()
            for draft in result.pin_drafts:
                writer.writerow({key: draft.model_dump().get(key) for key in writer.fieldnames})
                target = root / draft.editable_template_path
                if target.resolve().parent != (root / "templates").resolve():
                    raise ValueError("Template path must remain in the handoff template directory")
                target.write_text(self.template_renderer.render_editable_template(merchant, draft))
        lines = [
            f"# {merchant.brand_name}: Pinterest Commerce Launch",
            "",
            f"Prepared: {result.generated_at.isoformat()}",
            f"Intelligence: {result.intelligence_mode}",
            "",
            "## Setup readiness",
            "",
        ]
        for task in result.setup_tasks:
            lines.extend(
                [
                    f"### {task.title} — {task.status}",
                    "",
                    task.instructions,
                    f"Evidence: {task.evidence_reference or 'Not supplied'}",
                    "",
                ]
            )
        lines.extend(["## Catalog quality", ""])
        lines.extend(f"- {item.severity}: {item.message}" for item in result.findings)
        lines.extend(
            [
                "",
                "## Baseline",
                "",
                "```json",
                json.dumps(result.baseline, indent=2),
                "```",
                "",
                "## Merchant operating guide",
                "",
                "1. Complete pending tasks and verify native sync in your own accounts.",
                "2. Open/edit the SVG templates in a vector editor. The merchant-owned photograph "
                "must remain accessible; templates reference its URL and do not embed its bytes.",
                "3. Review image legibility and export the chosen layout to 1000x1500 PNG/JPEG. "
                "Host it on your approved CDN, update catalog image_url/dimensions and regenerate. "
                "Draft publication uses source photography; SVG is an editable template.",
                "4. Review every Pin's exact title, description, media, destination and board. "
                "Each selected Pin needs separate explicit approval before launch publication.",
                "5. Use your Pinterest account or authorized scheduler to manage future content. "
                "This handoff does not need the agency's AI or premium service to remain readable.",
                "6. Check native feeds, stock, event deduplication and permissions "
                "after account changes. Store exports must keep their real source age.",
                "7. Compare Pinterest, GA4 and store attribution; don't add their sales.",
                "8. Reuse merchant-owned products/assets through JSON contracts. Never export "
                "Pinterest audiences for off-platform email, WhatsApp or advertising targeting.",
                "",
                "No account, claim, tracking installation, ads spend or live publication is "
                "implied by creation of this bundle.",
                "",
            ]
        )
        (root / "HANDOFF.md").write_text("\n".join(lines))
        return str(root)
