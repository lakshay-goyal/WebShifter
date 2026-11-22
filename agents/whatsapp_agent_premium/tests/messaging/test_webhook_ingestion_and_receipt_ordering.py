from datetime import UTC, datetime, timedelta

import pytest

from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.data_models.application_exceptions import DataCollectionError
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_models.conversation_records import ConversationMessage
from whatsapp_agent_premium.messaging.event_ingestion_and_receipts import (
    StoreAndWhatsAppEventIngestionService,
)
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.sqlite_tenant_repository import (
    SqliteTenantRecordRepository,
)
from whatsapp_agent_premium.privacy.customer_data_protection import (
    CustomerDataCollectionAndPrivacyService,
)

NOW = datetime(2026, 11, 22, 10, tzinfo=UTC)


class Source:
    def __init__(self, snapshot):
        self.snapshot = snapshot

    def collect_client_data(self, tenant_id, window):
        return self.snapshot.model_copy(deep=True)


@pytest.fixture
def setup(tmp_path):
    tenant = ClientTenantSettings(
        id="store",
        name="Store",
        sources=[{"kind": "json", "options": {"path": "unused"}}],
        whatsapp={"waba_id": "waba", "phone_number_id": "phone-id"},
    )
    repository = SqliteTenantRecordRepository(tmp_path / "db.sqlite")
    snapshot = CollectedClientData(
        tenant_id="store",
        contacts=[
            CustomerContact(
                id="canonical",
                phone="+91 91234 56789",
                human_active=True,
                marketing_consent="unknown",
            )
        ],
    )
    repository.save_tenant_record("store", "snapshot", "latest", snapshot.model_dump(mode="json"))
    snapshots = CustomerDataCollectionAndPrivacyService(Source(snapshot), repository)
    service = StoreAndWhatsAppEventIngestionService(
        tenant, repository, snapshots, AuditLoggingAndTracingService(repository)
    )
    return service, repository, snapshots


def inbound(text="hello", provider_id="in-1", phone="919123456789", at=NOW):
    return {
        "object": "whatsapp_business_account",
        "entry": [
            {
                "id": "waba",
                "changes": [
                    {
                        "field": "messages",
                        "value": {
                            "metadata": {"phone_number_id": "phone-id"},
                            "messages": [
                                {
                                    "id": provider_id,
                                    "from": phone,
                                    "timestamp": str(int(at.timestamp())),
                                    "type": "text",
                                    "text": {"body": text},
                                }
                            ],
                        },
                    }
                ],
            }
        ],
    }


def receipt(status, provider_id="out-1", phone="919123456789", at=NOW):
    return {
        "object": "whatsapp_business_account",
        "entry": [
            {
                "id": "waba",
                "changes": [
                    {
                        "field": "messages",
                        "value": {
                            "metadata": {"phone_number_id": "phone-id"},
                            "statuses": [
                                {
                                    "id": provider_id,
                                    "recipient_id": phone,
                                    "timestamp": str(int(at.timestamp())),
                                    "status": status,
                                }
                            ],
                        },
                    }
                ],
            }
        ],
    }


def test_inbound_deduplicates_and_never_resumes_human(setup):
    service, repository, snapshots = setup
    first = service.ingest_verified_meta_webhook(
        inbound("email me test@example.com LINK 123456"), NOW
    )
    second = service.ingest_verified_meta_webhook(
        inbound("email me test@example.com LINK 123456"), NOW
    )
    assert first["accepted"] == 1
    assert second["duplicates"] == 1
    message = repository.list_tenant_records("store", "managed_message")[0]
    assert message["contact_id"] == "canonical"
    assert "test@example.com" not in message["body_redacted"]
    assert "123456" not in message["body_redacted"]
    current = snapshots.apply_latest_contact_safety_updates(
        "store", CustomerContact(id="canonical", phone="+919123456789", human_active=True)
    )
    assert current.human_active
    assert current.last_inbound_at == NOW
    assert current.marketing_consent == "unknown"


def test_stop_unknown_phone_suppresses_later_canonical_contact(setup):
    service, repository, snapshots = setup
    service.ingest_verified_meta_webhook(inbound("STOP", phone="918888888888"), NOW)
    assert snapshots.is_contact_marketing_suppressed(
        "store", CustomerContact(id="new-id", phone="+918888888888")
    )
    assert len(repository.list_tenant_records("store", "suppression")) == 2


def test_late_inbound_cannot_move_service_window_backward(setup):
    service, _repository, snapshots = setup
    service.ingest_verified_meta_webhook(inbound(provider_id="new"), NOW)
    service.ingest_verified_meta_webhook(
        inbound(provider_id="old", at=NOW - timedelta(hours=1)), NOW
    )
    current = snapshots.apply_latest_contact_safety_updates(
        "store", CustomerContact(id="canonical", phone="+919123456789")
    )
    assert current.last_inbound_at == NOW


def test_erasure_prevents_late_callback_recreation(setup):
    service, repository, snapshots = setup
    service.ingest_verified_meta_webhook(inbound(), NOW)
    snapshots.erase_contact_and_dependent_records("store", "canonical", NOW)
    result = service.ingest_verified_meta_webhook(inbound(provider_id="late"), NOW)
    assert result["erased"] == 1
    assert not repository.list_tenant_records("store", "managed_message")
    assert not repository.list_tenant_records("store", "event")
    assert not repository.list_tenant_records("store", "contact_patch")


def test_receipt_order_is_monotonic_and_failures_retained(setup):
    service, repository, _snapshots = setup
    message = ConversationMessage(
        id="local-out",
        contact_id="canonical",
        occurred_at=NOW - timedelta(minutes=1),
        direction="outbound",
        provider_id="out-1",
        status="submitted",
    )
    repository.save_tenant_record(
        "store", "managed_message", message.id, message.model_dump(mode="json")
    )
    repository.save_tenant_record(
        "store",
        "outbox",
        message.id,
        {
            "id": message.id,
            "contact_id": "canonical",
            "status": "submitted",
            "provider_id": "out-1",
            "campaign_id": "campaign",
        },
    )
    for state in ["read", "delivered", "sent", "failed"]:
        service.ingest_verified_meta_webhook(receipt(state), NOW)
    stored = repository.get_required_tenant_record("store", "managed_message", message.id)
    assert stored["status"] == "read"
    assert stored["read_at"]
    assert stored["delivered_at"]
    assert repository.get_required_tenant_record("store", "outbox", message.id)["status"] == "read"
    assert any(
        e["data"].get("status") == "failed"
        for e in repository.list_tenant_records("store", "event")
    )


def test_early_receipt_reconciles_after_provider_mapping(setup):
    service, repository, _snapshots = setup
    service.ingest_verified_meta_webhook(receipt("delivered"), NOW)
    assert service.reconcile_pending_delivery_receipts(NOW)["pending"] == 1
    repository.save_tenant_record(
        "store",
        "outbox",
        "local",
        {
            "id": "local",
            "contact_id": "canonical",
            "status": "submitted",
            "provider_id": "out-1",
            "campaign_id": "campaign",
            "submitted_at": (NOW - timedelta(seconds=5)).isoformat(),
        },
    )
    result = service.reconcile_pending_delivery_receipts(NOW)
    assert result["matched"] == 1
    assert (
        repository.get_required_tenant_record("store", "outbox", "local")["status"] == "delivered"
    )
    assert repository.get_required_tenant_record("store", "managed_message", "local")[
        "delivered_at"
    ]


def test_other_tenant_provider_mapping_is_not_visible(setup):
    service, repository, _snapshots = setup
    repository.save_tenant_record(
        "another",
        "outbox",
        "local",
        {"id": "local", "contact_id": "canonical", "status": "submitted", "provider_id": "out-1"},
    )
    service.ingest_verified_meta_webhook(receipt("read"), NOW)
    assert service.reconcile_pending_delivery_receipts(NOW)["pending"] == 1
    assert (
        repository.get_required_tenant_record("another", "outbox", "local")["status"] == "submitted"
    )


def test_shopify_checkout_update_is_not_abandonment_and_order_completes_token(setup):
    service, repository, _snapshots = setup
    checkout = {"token": "checkout-token", "customer": {"id": 123}, "updated_at": NOW.isoformat()}
    service.ingest_verified_shopify_webhook(checkout, "checkouts/update", "checkout-event", NOW)
    duplicate = service.ingest_verified_shopify_webhook(
        checkout, "checkouts/update", "checkout-event", NOW
    )
    service.ingest_verified_shopify_webhook(
        {
            "id": 1,
            "checkout_token": "checkout-token",
            "customer": {"id": 123},
            "created_at": NOW.isoformat(),
        },
        "orders/paid",
        "order-event",
        NOW,
    )
    events = repository.list_tenant_records("store", "event")
    assert {e["kind"] for e in events} == {"checkout.updated", "checkout.completed"}
    assert all(e["checkout_token"] == "checkout-token" for e in events)
    assert all(e["contact_id"] is None for e in events)
    assert duplicate["duplicates"] == 1
    assert not repository.list_tenant_records("store", "contact_patch")


def test_shopify_unsupported_topic_fails_explicitly(setup):
    service, _repository, _snapshots = setup
    with pytest.raises(DataCollectionError):
        service.ingest_verified_shopify_webhook({}, "products/delete", "event", NOW)


def test_shopify_customer_erasure_blocks_linked_event_recreation(setup):
    service, repository, snapshots = setup
    snapshot = CollectedClientData(
        tenant_id="store",
        contacts=[
            CustomerContact(
                id="canonical",
                phone="+919123456789",
                customer_id="gid://shopify/Customer/123",
                identity_verified=True,
            )
        ],
    )
    repository.save_tenant_record("store", "snapshot", "latest", snapshot.model_dump(mode="json"))
    snapshots.source = Source(snapshot)
    service.ingest_verified_shopify_webhook(
        {"id": 1, "checkout_token": "token", "customer": {"id": 123}},
        "orders/create",
        "order-event",
        NOW,
    )
    assert repository.list_tenant_records("store", "event")[0]["contact_id"] == "canonical"
    snapshots.erase_contact_and_dependent_records("store", "canonical", NOW)
    assert not repository.list_tenant_records("store", "event")


def test_human_request_sets_handoff_patch_and_no_reply_is_queued(setup):
    service, repository, _snapshots = setup
    service.ingest_verified_meta_webhook(inbound("human"), NOW)
    patches = repository.list_tenant_records("store", "contact_patch")
    assert all(p.get("human_active") is True for p in patches)
    assert not repository.list_tenant_records("store", "outbox")


def test_ambiguous_contact_phone_still_honors_stop_without_identity_merge(setup):
    service, repository, snapshots = setup
    snapshot = CollectedClientData(
        tenant_id="store",
        contacts=[
            CustomerContact(id="one", phone="+919123456789"),
            CustomerContact(id="two", phone="+919123456789"),
        ],
    )
    repository.save_tenant_record("store", "snapshot", "latest", snapshot.model_dump(mode="json"))
    service.ingest_verified_meta_webhook(inbound("STOP"), NOW)
    assert snapshots.is_contact_marketing_suppressed("store", snapshot.contacts[0])
    assert snapshots.is_contact_marketing_suppressed("store", snapshot.contacts[1])
    assert all(e["customer_id"] is None for e in repository.list_tenant_records("store", "event"))


def test_future_inbound_is_rejected_without_opening_service_window(setup):
    service, repository, _snapshots = setup
    with pytest.raises(DataCollectionError, match="future"):
        service.ingest_verified_meta_webhook(inbound(at=NOW + timedelta(hours=1)), NOW)
    assert not repository.list_tenant_records("store", "contact_patch")
    assert not repository.list_tenant_records("store", "managed_message")


def test_erased_contact_receipt_cannot_recreate_event(setup):
    service, repository, snapshots = setup
    snapshots.erase_contact_and_dependent_records("store", "canonical", NOW)
    result = service.ingest_verified_meta_webhook(receipt("read"), NOW)
    assert result["erased"] == 1
    assert not repository.list_tenant_records("store", "event")


def test_receipt_matching_erased_mapping_is_dropped_even_without_phone(setup):
    service, repository, snapshots = setup
    snapshots.erase_contact_and_dependent_records("store", "canonical", NOW)
    repository.save_tenant_record(
        "store",
        "outbox",
        "held",
        {"id": "held", "contact_id": "canonical", "provider_id": "out-1", "status": "submitted"},
    )
    result = service.ingest_verified_meta_webhook(receipt("read", phone=""), NOW)
    assert result["erased"] == 1
    assert not repository.list_tenant_records("store", "event")
    assert not repository.list_tenant_records("store", "managed_message")
