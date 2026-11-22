"""Stock-aware content based on supplied keyword evidence and observed product signals."""

from datetime import datetime, timedelta
from hashlib import sha256
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from ..domain_models.pin_publication_models import PinContentDraft


class PinterestContentPlanningService:
    def __init__(self, configuration, catalog_validator):
        self._configuration = configuration
        self._catalog_validator = catalog_validator

    def _rank_products_by_supplied_evidence(self, snapshot, now):
        ranked = []
        for product in snapshot.products:
            keywords = [
                item
                for item in snapshot.keywords
                if item.category == product.category
                and item.observed_at is not None
                and 0 <= (now - item.observed_at).total_seconds() <= 90 * 86400
                and (not item.seasonal_months or now.month in item.seasonal_months)
            ]
            relative = max((item.relative_interest or 0 for item in keywords), default=0)
            observed_clicks = sum(
                item.outbound_clicks or 0
                for item in {row.record_id: row for row in snapshot.performance}.values()
                if item.product_id == product.product_id
                and 0 <= (now - item.observed_at).total_seconds() <= 30 * 86400
            )
            observed_orders = len(
                {
                    item.order_id
                    for item in snapshot.orders
                    if item.attribution_source == "merchant_utm"
                    and product.product_id in item.product_ids
                    and 0 <= (now - item.ordered_at).total_seconds() <= 30 * 86400
                }
            )
            score = (
                (100 if product.stock_quantity else 0)
                + relative / 10
                + min(observed_clicks, 100) / 10
                + min(observed_orders, 10)
            )
            ranked.append((score, product, keywords))
        return sorted(ranked, key=lambda item: (-item[0], item[1].product_id))

    def plan_board_and_seasonal_calendar(self, snapshot, now: datetime) -> dict:
        ranked = self._rank_products_by_supplied_evidence(snapshot, now)
        categories = sorted({product.category for product in snapshot.products})
        boards = [
            {
                "category": category,
                "suggested_title": f"{category} ideas",
                "description": f"Explore {category} from {self._configuration.brand_name}",
                "status": "proposal_only",
            }
            for category in categories
        ]
        keywords = [
            {
                "keyword": item.keyword,
                "category": item.category,
                "source": item.source,
                "observed_at": item.observed_at.isoformat() if item.observed_at else None,
                "freshness": "unknown"
                if item.observed_at is None
                else (
                    "current"
                    if 0 <= (now - item.observed_at).total_seconds() <= 90 * 86400
                    else "stale_or_future"
                ),
                "relative_interest": item.relative_interest,
                "seasonal_now": not item.seasonal_months or now.month in item.seasonal_months,
            }
            for item in snapshot.keywords
        ]
        calendar = []
        for index, (score, product, relevant) in enumerate(ranked[:4]):
            if not product.stock_quantity:
                continue
            keyword = relevant[0].keyword if relevant else product.category
            calendar.append(
                {
                    "week_start": (now + timedelta(days=7 * index)).date().isoformat(),
                    "product_id": product.product_id,
                    "theme": keyword,
                    "format_proposals": [
                        "product discovery",
                        "educational guide",
                        "collection inspiration",
                    ],
                    "selection_score": round(score, 2),
                    "status": "requires_content_and_asset_review",
                }
            )
        return {
            "board_proposals": boards,
            "keyword_evidence": keywords,
            "calendar": calendar,
            "research_caveat": "Supplied authorized evidence only; keyword evidence keeps its own observed_at; undated/stale evidence is not scored. Relative interest is not absolute search volume. The heuristic score is not a Pinterest ranking or guaranteed forecast.",
        }

    def create_verified_product_pin_drafts(self, snapshot, now: datetime) -> list[PinContentDraft]:
        drafts = []
        for _, product, _ in self._rank_products_by_supplied_evidence(snapshot, now):
            if self._catalog_validator.inspect_product_quality(product, now):
                continue
            identity = sha256(
                f"{snapshot.tenant_id}:{product.product_id}:{product.model_dump_json()}:{now.isoformat()}".encode()
            ).hexdigest()[:20]
            parsed = urlsplit(product.product_url)
            query = {
                key: value for key, value in parse_qsl(parsed.query) if not key.startswith("utm_")
            }
            query.update(utm_source="pinterest", utm_medium="organic_social", utm_campaign=identity)
            drafts.append(
                PinContentDraft(
                    tenant_id=snapshot.tenant_id,
                    draft_id=identity,
                    product_id=product.product_id,
                    product_fingerprint=sha256(product.model_dump_json().encode()).hexdigest(),
                    title=product.title,
                    description=f"Explore {product.title} from {self._configuration.brand_name}. View current product details and availability in our store.",
                    alt_text=f"{product.title}: merchant-provided product photograph",
                    board_id=self._configuration.board_ids_by_category.get(
                        product.category, self._configuration.default_board_id
                    ),
                    image_url=product.image_url,
                    destination_url=urlunsplit(parsed._replace(query=urlencode(query))),
                    creative_theme="product_discovery",
                    generated_at=now,
                )
            )
            if len(drafts) >= self._configuration.maximum_drafts_per_review:
                break
        return drafts
