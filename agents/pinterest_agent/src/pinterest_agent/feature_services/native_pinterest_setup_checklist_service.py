from pinterest_agent.domain_models.merchant_catalog_models import MerchantProfile
from pinterest_agent.domain_models.pinterest_launch_models import SetupTask


class NativePinterestSetupChecklistService:
    TASKS = {
        "business_account": (
            "Business profile and brand identity",
            "Merchant configures its Pinterest business account, brand name, logo and profile SEO. "
            "Record owner access and merchant-approved profile copy.",
        ),
        "website_claim": (
            "Website ownership claim",
            "Use Pinterest's current claim flow in the merchant account; apply its supplied "
            "DNS or website token manually and record successful ownership verification.",
        ),
        "native_catalog_sync": (
            "Merchant-owned native catalog synchronization",
            "Install/configure Pinterest's official commerce integration in the merchant-owned "
            "store. Check product feed processing, currency, stock and rejected items. "
            "This Python agent does not install or run a custom synchronization plugin.",
        ),
        "shopping_eligibility": (
            "Market and shopping eligibility",
            "Verify the account, target market, merchant guidelines and catalog eligibility "
            "in the current Pinterest account. Organic and Shopping eligibility differ.",
        ),
        "boards": (
            "Create or verify the recommended boards",
            "Review board titles/descriptions, create boards manually and supply IDs "
            "in board_ids_by_category before approving launch publication.",
        ),
        "tracking_tag": (
            "Pinterest tag and consent checks",
            "Enable the supported native tag, respect the merchant's consent settings and "
            "verify page/product/cart/purchase events in the platform's test tools.",
        ),
        "conversions_api": (
            "Conversions API and event deduplication",
            "Where supported/eligible, configure native server events; test a merchant-approved "
            "purchase with matching browser/server event IDs and record deduplication evidence. "
            "Do not claim two attributed systems as two sales.",
        ),
        "landing_page_test": (
            "Product link and checkout test",
            "Open each launch destination on mobile, verify current price/stock, shipping "
            "information and checkout. Record observed results rather than inferred reachability.",
        ),
        "publishing_access": (
            "Authorized API publishing access",
            "Merchant authorizes the appropriate current Pinterest app access/scopes and "
            "confirms account identity and board ownership. Tokens remain in environment secrets.",
        ),
        "image_export": (
            "Raster export and visual quality review",
            "Open editable SVG templates, inspect photography/legibility, export PNG or JPEG "
            "1000x1500 files to the merchant CDN, update draft image_url and regenerate the "
            "draft before approval. SVG files are editable templates, not API media.",
        ),
        "merchant_handoff": (
            "Merchant training and ownership handoff",
            "Review portable deliverables, native feed health, content selection/approval, "
            "posting instructions and tracking limits; revoke temporary agency access as agreed.",
        ),
    }

    def prepare_setup_tasks(self, merchant: MerchantProfile) -> list[SetupTask]:
        supplied = {item.task_id: item for item in merchant.setup_evidence}
        unknown = set(supplied) - set(self.TASKS)
        if unknown:
            raise ValueError(f"Unknown setup evidence task IDs: {sorted(unknown)}")
        tasks = []
        for task_id, (title, instructions) in self.TASKS.items():
            evidence = supplied.get(task_id)
            if task_id == "native_catalog_sync" and merchant.store_platform == "other":
                instructions += " Native integration availability for this platform is unverified."
            tasks.append(
                SetupTask(
                    task_id=task_id,
                    title=title,
                    instructions=instructions,
                    status=evidence.status if evidence else "pending",
                    evidence_reference=evidence.evidence_reference if evidence else None,
                )
            )
        return tasks
