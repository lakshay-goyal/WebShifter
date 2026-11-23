import sqlite3
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path

import pytest

from pinterest_agent_premium.application_factories.pinterest_growth_application_factory import (
    PinterestGrowthApplicationFactory,
)
from pinterest_agent_premium.domain_models.pin_publication_models import (
    PublicationReceipt,
    UncertainPublicationError,
)
from pinterest_agent_premium.feature_services.approved_pin_publishing_service import (
    ApprovedPinPublishingService,
)
from pinterest_agent_premium.feature_services.catalog_quality_validation_service import (
    CatalogQualityValidationService,
)
from pinterest_agent_premium.feature_services.pin_content_quality_validation_service import (
    PinContentQualityValidationService,
)
from pinterest_agent_premium.feature_services.selected_pin_approval_service import (
    SelectedPinApprovalService,
)
from pinterest_agent_premium.infrastructure_adapters.json_merchant_snapshot_source import (
    JsonMerchantSnapshotSource,
)


class SpyPublisher:
    def __init__(self, uncertain=False):
        self.calls = 0
        self.uncertain = uncertain

    def publish_selected_pin(self, approval):
        self.calls += 1
        if self.uncertain:
            raise UncertainPublicationError("Possible acceptance")
        return PublicationReceipt(status="dry_run")


def schedule(configuration, repository, draft, now):
    return SelectedPinApprovalService(
        configuration, repository, repository
    ).approve_and_schedule_selected_pin(
        draft.draft_id, "test operator", now, now + timedelta(days=1), now
    )


def worker(configuration, repository, publisher):
    return ApprovedPinPublishingService(
        configuration,
        JsonMerchantSnapshotSource(Path(configuration.snapshot_path)),
        repository,
        repository,
        CatalogQualityValidationService(configuration),
        publisher,
        PinContentQualityValidationService(),
    )


def test_selected_pin_dry_run_is_terminal_and_not_published(configuration, repository, draft, now):
    job_id = schedule(configuration, repository, draft, now)
    app = PinterestGrowthApplicationFactory(configuration, repository).build_growth_application()
    assert app.publishing.publish_due_selected_pins(now) == [
        {"job_id": job_id, "status": "dry_run"}
    ]
    assert app.publishing.publish_due_selected_pins(now) == []
    assert repository.list_publishing_jobs("demo")[0]["provider_pin_id"] is None


def test_tenant_isolation(configuration, repository, draft, now):
    schedule(configuration, repository, draft, now)
    assert repository.list_pin_drafts("other") == []
    assert repository.claim_next_due_job("other", now) is None
    with pytest.raises(ValueError, match="not found"):
        repository.load_pin_draft("other", draft.draft_id)


def test_concurrent_workers_claim_once(configuration, repository, draft, now):
    schedule(configuration, repository, draft, now)
    with ThreadPoolExecutor(max_workers=4) as pool:
        claims = list(pool.map(lambda _: repository.claim_next_due_job("demo", now), range(4)))
    assert sum(item is not None for item in claims) == 1


def test_stock_change_blocks_before_publisher(configuration, repository, draft, now, snapshot):
    schedule(configuration, repository, draft, now)
    data = snapshot.model_dump()
    data["products"][0]["stock_quantity"] = 0
    Path(configuration.snapshot_path).write_text(
        type(snapshot).model_validate(data).model_dump_json()
    )
    publisher = SpyPublisher()
    assert (
        worker(configuration, repository, publisher).publish_due_selected_pins(now)[0]["status"]
        == "blocked"
    )
    assert publisher.calls == 0


def test_stale_snapshot_blocks_before_publisher(configuration, repository, draft, now, snapshot):
    schedule(configuration, repository, draft, now)
    data = snapshot.model_copy(update={"collected_at": now - timedelta(days=20)})
    Path(configuration.snapshot_path).write_text(data.model_dump_json())
    publisher = SpyPublisher()
    assert (
        worker(configuration, repository, publisher).publish_due_selected_pins(now)[0]["status"]
        == "blocked"
    )
    assert publisher.calls == 0


def test_approval_tampering_is_rejected(configuration, repository, draft, now):
    schedule(configuration, repository, draft, now)
    with sqlite3.connect(configuration.database_path) as db:
        row = db.execute("SELECT approval FROM publishing_jobs").fetchone()[0]
        db.execute(
            "UPDATE publishing_jobs SET approval=?",
            (row.replace("Oak Coffee Table", "Fake product"),),
        )
    publisher = SpyPublisher()
    assert (
        worker(configuration, repository, publisher).publish_due_selected_pins(now)[0]["status"]
        == "blocked"
    )
    assert publisher.calls == 0


def test_configuration_change_invalidates_dry_run_approval(configuration, repository, draft, now):
    schedule(configuration, repository, draft, now)
    changed = configuration.model_copy(update={"pinterest_account_id": "other"})
    publisher = SpyPublisher()
    assert (
        worker(changed, repository, publisher).publish_due_selected_pins(now)[0]["status"]
        == "blocked"
    )
    assert publisher.calls == 0


def test_uncertain_submission_is_never_retried(configuration, repository, draft, now):
    schedule(configuration, repository, draft, now)
    publisher = SpyPublisher(uncertain=True)
    service = worker(configuration, repository, publisher)
    assert service.publish_due_selected_pins(now)[0]["status"] == "uncertain"
    assert service.publish_due_selected_pins(now + timedelta(hours=1)) == []
    assert publisher.calls == 1
    repository.reconcile_uncertain_job(
        "demo",
        repository.list_publishing_jobs("demo")[0]["job_id"],
        "123456",
        "operator verified in Pinterest",
    )
    assert repository.list_publishing_jobs("demo")[0]["status"] == "published"


def test_crashed_worker_is_held_after_lease_expiry(configuration, repository, draft, now):
    schedule(configuration, repository, draft, now)
    repository.claim_next_due_job("demo", now)
    assert repository.claim_next_due_job("demo", now + timedelta(minutes=6)) is None
    assert repository.list_publishing_jobs("demo")[0]["status"] == "uncertain"


def test_same_photo_destination_with_new_copy_or_tracking_is_duplicate(
    configuration, repository, draft, now
):
    schedule(configuration, repository, draft, now)
    duplicate = draft.model_copy(
        update={
            "draft_id": "new-id",
            "title": "Different wording",
            "destination_url": draft.destination_url + "&utm_content=second",
        }
    )
    repository.save_pin_draft(duplicate)
    with pytest.raises(ValueError, match="already has"):
        schedule(configuration, repository, duplicate, now)


def test_blocked_job_allows_new_draft_and_new_selection(configuration, repository, draft, now):
    job_id = schedule(configuration, repository, draft, now)
    repository.claim_next_due_job("demo", now)
    repository.finish_publishing_job("demo", job_id, "blocked", "Known rejection before transport")
    new_draft = draft.model_copy(update={"draft_id": "new-version"})
    repository.save_pin_draft(new_draft)
    new_job = schedule(configuration, repository, new_draft, now)
    assert new_job != job_id


def test_dry_run_content_can_be_selected_again_only_as_new_live_draft(
    configuration, repository, draft, now
):
    schedule(configuration, repository, draft, now)
    app = PinterestGrowthApplicationFactory(configuration, repository).build_growth_application()
    app.publishing.publish_due_selected_pins(now)
    new_draft = draft.model_copy(update={"draft_id": "new-live-version"})
    repository.save_pin_draft(new_draft)
    live_configuration = configuration.model_copy(update={"live_publication_enabled": True})
    live_id = schedule(live_configuration, repository, new_draft, now)
    assert live_id
    assert len(repository.list_publishing_jobs("demo")) == 2


def test_destination_tampering_is_rejected_against_verified_product(
    configuration, repository, draft, now
):
    changed = draft.model_copy(
        update={
            "draft_id": "other-destination",
            "destination_url": "https://store.example.com/not-the-product",
        }
    )
    repository.save_pin_draft(changed)
    schedule(configuration, repository, changed, now)
    publisher = SpyPublisher()
    assert (
        worker(configuration, repository, publisher).publish_due_selected_pins(now)[0]["status"]
        == "blocked"
    )
    assert publisher.calls == 0
