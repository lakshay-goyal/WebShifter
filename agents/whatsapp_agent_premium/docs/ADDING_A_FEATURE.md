# Add a feature without hunting through the whole project

Read [START_HERE.md](../START_HERE.md) for the vocabulary and
[NAMING_CONVENTIONS.md](NAMING_CONVENTIONS.md) for naming rules.

## Choose the home for the behavior

| New behavior | Add it in |
|---|---|
| Read another store or export format | `data_sources/` |
| Calculate another performance measure | `reporting/performance_metric_calculations.py` or an injected calculator |
| Propose another customer journey | `campaigns/customer_journey_planning.py` |
| Add an assistant's product, lead or support capability | `customer_assistance/` |
| Add a condition that must hold before sending | `messaging/send_permission_checks.py` |
| Use another delivery provider | A provider-specific file in `messaging/` |
| Save records through another database | `persistence/` |
| Expose an operation over HTTP | The matching group in `api/routes/` |
| Add a scheduled command | `command_line_interface.py`, calling an application service |

## Example: add another read-only data source

The source contract is
`ClientDataSource.collect_client_data(tenant_id, window) → CollectedClientData`.
The source reads evidence; it never sends a message or decides consent.

```python
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.source_factory import ClientDataSourceFactory


class WarehouseInventoryDataSource:
    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData:
        """Read authorized inventory and return tenant-scoped canonical records."""
        raise NotImplementedError("Implement the authorized warehouse read here")


ClientDataSourceFactory.register_data_source_builder(
    "warehouse_inventory",
    lambda options, credentials, http_client: WarehouseInventoryDataSource(),
)
```

This is an extension example, not an installed connector. After implementing it,
select `warehouse_inventory` in the client's source configuration. The reporting
workflow and campaign services still receive the same canonical data.

## Example: add a journey proposal

Implement `CustomerJourneyProposalStrategy.propose_customer_journey_campaigns()`.
Inject the strategy into `CustomerJourneyCampaignPlanner(strategies=[...])`.
Preserve existing consent and evidence checks. A proposal should identify its
evidence, audience and objective; it does not call Meta or approve itself.

## Connect the feature once

`application/application_factory.py` is the construction point. Register or
construct the new implementation there, then pass it to the relevant service.
Factories choose objects; they do not contain send authorization or workflows.
Inject fake sources, providers or repositories in tests instead of adding
test-only branches to business methods.

For an API operation, put the request model in `api/request_models.py` and the
endpoint in its feature route group. Require the appropriate viewer/operator
dependency. Have the endpoint call a descriptive application-service method.

## Verify behavior and update the map

Write meaningful behavior/security cases in the matching `tests/` feature folder.
For model-backed behavior, define representative cases and independent expected
results under `evals/` before implementation. Keep scenarios synthetic.

Run the relevant tests while developing, then the full suite and offline
evaluations when changing shared contracts. Update CODE_MAP.md and the feature's
documentation so the next person can find the new behavior.
