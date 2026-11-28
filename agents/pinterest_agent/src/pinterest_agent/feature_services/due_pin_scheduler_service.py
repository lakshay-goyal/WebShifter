"""Publish individually approved Pins when their window opens, without an operator click.

Only Pins that already carry an exact per-Pin approval are considered, and only after the
tenant operator enabled scheduled publishing. Each claim is an atomic SQLite state change,
so overlapping scheduler runs (CLI loop, HTTP trigger) never submit a Pin twice.
"""

from datetime import timedelta


class DuePinSchedulerService:
    def __init__(self, configuration, repository, publication_service, analytics_service=None):
        self.configuration = configuration
        self.repository = repository
        self.publication_service = publication_service
        self.analytics_service = analytics_service

    def run_due_publications(self, now, limit: int = 20) -> dict:
        tenant = self.configuration.merchant.tenant_id
        expired = self.repository.expire_lapsed_approvals(tenant, now)
        results = []
        for pin_id in self.repository.list_due_pin_ids(tenant, now, limit):
            try:
                outcome = self.publication_service.publish_due_selected_pin(pin_id, now)
                results.append({"pin_id": pin_id, "status": outcome.status})
                if outcome.status == "rate_limited":
                    break  # Back off the whole tenant until the next cycle.
            except ValueError as error:
                results.append({"pin_id": pin_id, "status": "skipped", "message": str(error)})
        withdrawn = []
        if self.configuration.auto_withdraw_unavailable_live_pins:
            for action in self.repository.list_live_pin_actions(tenant, ("pending",)):
                if action["action"] != "withdraw":
                    continue
                outcome = self.publication_service.apply_live_pin_action(action["action_id"], now)
                withdrawn.append({"action_id": action["action_id"], "status": outcome.status})
        return {"expired": expired, "publications": results, "withdrawn": withdrawn}

    def analytics_due(self, last_pulled_at, now) -> bool:
        if self.analytics_service is None or self.configuration.publication_mode != "live":
            return False
        return last_pulled_at is None or now - last_pulled_at >= timedelta(hours=20)
