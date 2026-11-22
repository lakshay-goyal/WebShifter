"""Turn evidence-backed journey proposals into deduplicated reviewable drafts."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta

from .domain import Period


class JourneyDraftService:
    def __init__(self, application):
        self.application = application

    def run(self, now: datetime, *, create_drafts: bool = False, limit: int = 25) -> list[dict]:
        if limit < 1 or limit > 100:
            raise ValueError("journey limit must be between 1 and 100")
        app = self.application
        with app.repository.lease(app.config.id, "journey-lease", now) as acquired:
            if not acquired:
                return [{"status": "already_running"}]
            snapshot = app.snapshots.refresh(now)
            analysis = app.analyzer.analyze(
                snapshot, Period(start=now - timedelta(days=7), end=now)
            )
            proposals = app.journeys.plan(snapshot, analysis, now)
            result = []
            for proposal in proposals[:limit]:
                # Evidence IDs distinguish a genuinely new event from the same daily proposal.
                material = [
                    proposal.brief.kind,
                    sorted(proposal.customer_ids),
                    sorted(proposal.evidence),
                ]
                key = hashlib.sha256(json.dumps(material, sort_keys=True).encode()).hexdigest()
                data = {
                    "id": key,
                    "brief": proposal.brief.model_dump(mode="json"),
                    "customer_ids": proposal.customer_ids,
                    "evidence": proposal.evidence,
                    "status": "proposed",
                }
                previous = app.repository.get(app.config.id, "proposal", key)
                if previous and previous.get("draft_id"):
                    data = previous
                elif create_drafts:
                    date = proposal.brief.verified_facts.get(f"{proposal.brief.kind}.date")
                    scheduled_at = datetime.fromisoformat(date) if date else now
                    draft = app.campaigns.draft(
                        proposal.brief, proposal.customer_ids, now, scheduled_at
                    )
                    data.update({"draft_id": draft.id, "status": "draft"})
                    app.repository.put(app.config.id, "proposal", key, data)
                result.append(data)
            return result
