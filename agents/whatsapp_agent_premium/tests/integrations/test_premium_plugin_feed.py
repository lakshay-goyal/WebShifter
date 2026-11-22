from datetime import UTC, datetime

import httpx
import pytest

from whatsapp_agent_premium.data_models.application_exceptions import DataCollectionError
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.premium_plugin_feed import PremiumPluginFeedDataSource


def collect(pages, account="123:456"):
    requests = []

    def respond(request):
        requests.append(request)
        return httpx.Response(200, json=pages[len(requests) - 1])

    client = httpx.Client(transport=httpx.MockTransport(respond))
    source = PremiumPluginFeedDataSource(
        "https://store.example/feed", "x" * 32, account, client=client
    )
    result = source.collect_client_data(
        "client",
        TimeWindow(start=datetime(2026, 1, 1, tzinfo=UTC), end=datetime(2026, 2, 1, tzinfo=UTC)),
    )
    return result, requests


def page(records, cursor=None, **changes):
    return {
        "version": 1,
        "tenant_id": "client",
        "account_key": "123:456",
        "collected_at": "2026-02-01T00:00:00Z",
        "records": records,
        "products": [],
        "orders": [],
        "next_cursor": cursor,
        **changes,
    }


def conversation(status="open"):
    return {
        "id": "conversation:abc",
        "kind": "conversation",
        "parent": "",
        "value": {
            "id": "conversation:abc",
            "account": "123:456",
            "phone": "919876543210",
            "status": status,
            "lastCustomerAt": 1769900000000,
            "verified_customer_id": "17",
            "country": "IN",
        },
    }


def test_paginated_feed_preserves_explicit_consent_and_verified_identity_without_text():
    records = [
        conversation(),
        {
            "id": "consent:abc",
            "kind": "consent",
            "parent": "conversation:abc",
            "value": {
                "account": "123:456",
                "optedIn": True,
                "evidence": "signed form",
                "at": 1769900000000,
            },
        },
        {
            "id": "m1",
            "kind": "message",
            "parent": "conversation:abc",
            "value": {
                "id": "m1",
                "actor": "customer",
                "occurredAt": 1769900000000,
                "body": "private text",
            },
        },
    ]
    snapshot, requests = collect([page(records[:1], "1:0"), page(records[1:])])
    contact = snapshot.contacts[0]
    assert contact.marketing_consent == "granted"
    assert contact.identity_verified and contact.customer_id == "17"
    assert contact.country == "IN"
    assert snapshot.messages[0].body_redacted is None
    assert requests[1].url.params["cursor"] == "1:0"
    assert requests[0].headers["authorization"] == "Bearer " + "x" * 32


def test_stop_overrides_consent_and_wrong_account_consent_is_unknown():
    consent = {
        "id": "c",
        "kind": "consent",
        "parent": "conversation:abc",
        "value": {"account": "other", "optedIn": True, "evidence": "form", "at": 1769900000000},
    }
    assert collect([page([conversation(), consent])])[0].contacts[0].marketing_consent == "unknown"
    assert (
        collect([page([conversation("suppressed"), consent])])[0].contacts[0].marketing_consent
        == "revoked"
    )


@pytest.mark.parametrize(
    "changes",
    [{"tenant_id": "other"}, {"account_key": "other"}, {"version": 2}, {"next_cursor": "invalid"}],
)
def test_rejects_wrong_binding_or_contract(changes):
    with pytest.raises(DataCollectionError):
        collect([page([], **changes)])


def test_repeated_cursor_and_account_changes_never_return_partial_success():
    with pytest.raises(DataCollectionError):
        collect([page([], "1:0"), page([], "1:0")])
    with pytest.raises(DataCollectionError):
        collect([page([], "1:0"), page([], account_key="changed")])


def test_verified_link_only_enriches_country_when_the_same_destination_phone_matches():
    from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
    from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
    from whatsapp_agent_premium.data_sources.collected_data_merging import CollectedClientDataMerger

    def merge(verified, phone):
        return (
            CollectedClientDataMerger()
            .merge_collected_client_data(
                [
                    CollectedClientData(
                        tenant_id="a",
                        contacts=[
                            CustomerContact(
                                id="conversation:x",
                                customer_id="17",
                                identity_verified=verified,
                                phone="+919876543210",
                            )
                        ],
                    ),
                    CollectedClientData(
                        tenant_id="a",
                        contacts=[
                            CustomerContact(id="17", customer_id="17", phone=phone, country="IN")
                        ],
                    ),
                ],
                "a",
            )
            .contacts[0]
        )

    assert merge(True, "919876543210").country == "IN"
    assert merge(False, "919876543210").country is None
    assert merge(True, "919999999999").country is None
    assert merge(True, "919876543210").marketing_consent == "unknown"


@pytest.mark.parametrize(
    "records",
    [
        [None],
        [{"id": "c", "kind": "conversation", "parent": "", "value": None}],
        [conversation(), conversation()],
    ],
)
def test_malformed_or_duplicate_evidence_is_rejected(records):
    with pytest.raises(DataCollectionError):
        collect([page(records)])


def test_empty_commerce_is_known_only_when_woocommerce_is_available():
    assert collect([page([], commerce_available=True)])[0].capabilities["orders"] is True
    assert collect([page([], commerce_available=False)])[0].capabilities["orders"] is False
    with pytest.raises(DataCollectionError):
        collect([page([], "1:0", commerce_available=True), page([], commerce_available=False)])
