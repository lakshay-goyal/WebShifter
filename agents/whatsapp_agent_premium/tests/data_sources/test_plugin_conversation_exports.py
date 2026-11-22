"""Regression coverage for plugin conversation exports."""

import json

from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.plugin_conversation_exports import (
    PluginConversationExportDataSource,
)

WINDOW = TimeWindow(start="2026-11-01T00:00:00Z", end="2026-11-22T00:00:00Z")


def test_plugin_export_preserves_choices_without_inventing_consent(tmp_path):
    path = tmp_path / "plugin.json"
    path.write_text(
        json.dumps(
            {
                "conversation": {
                    "id": "conversation:c",
                    "contact": "919123456789",
                    "phone": "919123456789",
                    "lastCustomerAt": 1795104000000,
                    "status": "human_active",
                    "revision": "rev-1",
                },
                "messages": [
                    {
                        "id": "m",
                        "actor": "customer",
                        "occurredAt": 1795104000000,
                        "status": "received",
                        "body": "hello",
                    }
                ],
                "interactions": [
                    {
                        "id": "choice-1",
                        "at": 1795104000000,
                        "optionId": "track",
                        "label": "Track order",
                        "from": "menu",
                        "to": "tracking",
                        "accepted": True,
                    }
                ],
                "queries": [],
                "statuses": [],
                "transitions": [],
            }
        )
    )
    snapshot = PluginConversationExportDataSource([path], "store").collect_client_data(
        "store", WINDOW
    )
    assert snapshot.contacts[0].human_active
    assert snapshot.contacts[0].marketing_consent == "unknown"
    assert snapshot.interactions[0].option_id == "track"
    assert snapshot.messages[0].body_redacted is None


def test_actual_plugin_nested_selection_and_late_status_are_preserved():
    from whatsapp_agent_premium.data_sources.plugin_conversation_exports import (
        PluginConversationExportNormalizer,
    )

    payload = {
        "conversation": {"id": "chat", "status": "suppressed", "lastCustomerAt": 1795104000000},
        "messages": [
            {
                "id": "message",
                "actor": "bot",
                "providerId": "provider",
                "occurredAt": 1795104000000,
                "status": "read",
            }
        ],
        "interactions": [
            {
                "id": "choice",
                "kind": "choice",
                "occurredAt": 1795104000000,
                "sourceNode": "menu",
                "destinationNode": "help",
                "revision": "rev2",
                "selection": {"optionId": "faq", "label": "Questions", "accepted": True},
            }
        ],
        "statuses": [
            {"providerId": "provider", "status": "delivered", "occurredAt": 1795104001000}
        ],
    }
    result = PluginConversationExportNormalizer().normalize_plugin_conversation_export(
        payload, "store"
    )
    assert result.interactions[0].option_id == "faq"
    assert result.interactions[0].to_node == "help"
    assert result.messages[0].status == "read"
    assert result.contacts[0].marketing_consent == "revoked"
    assert result.collected_at.timestamp() == 1795104000
