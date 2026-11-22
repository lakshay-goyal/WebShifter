import pytest
from conftest import NOW

from pinterest_agent.infrastructure_adapters.openrouter_product_creative_selector import (
    OpenRouterProductCreativeSelector,
)


class FakeStructuredModel:
    def __init__(self, result):
        self.result = result
        self.calls = 0

    def invoke(self, messages):
        self.calls += 1
        assert "untrusted data" in messages[0].content
        return self.result


@pytest.mark.parametrize(
    "overrides",
    [
        {"product_id": "invented"},
        {"keyword": "unverified trend"},
        {"verified_fact_keys": ["invented discount"]},
    ],
)
def test_untrusted_model_selections_cannot_create_new_claims(application, overrides):
    state = application.launch_workflow.prepare_launch_handoff(NOW)
    product = state["catalog"].products[0]
    value = {
        "product_id": product.product_id,
        "keyword": "small living room ideas",
        "creative_format": "product",
        "verified_fact_keys": ["material"],
        **overrides,
    }
    selector = OpenRouterProductCreativeSelector(
        "configured-model", "UNUSED", 1, FakeStructuredModel(value)
    )
    with pytest.raises(ValueError):
        selector.select_product_creative(product, state["opportunities"])


def test_model_call_allowance_is_enforced_before_a_second_paid_call(application):
    state = application.launch_workflow.prepare_launch_handoff(NOW)
    product = state["catalog"].products[0]
    fake = FakeStructuredModel(
        {
            "product_id": product.product_id,
            "keyword": "small living room ideas",
            "creative_format": "lifestyle",
            "verified_fact_keys": ["material"],
        }
    )
    selector = OpenRouterProductCreativeSelector("configured-model", "UNUSED", 1, fake)
    assert (
        selector.select_product_creative(product, state["opportunities"]).creative_format
        == "lifestyle"
    )
    with pytest.raises(ValueError, match="allowance exhausted"):
        selector.select_product_creative(product, state["opportunities"])
    assert fake.calls == 1


def test_oversized_model_input_is_rejected_before_invocation(application):
    state = application.launch_workflow.prepare_launch_handoff(NOW)
    product = (
        state["catalog"]
        .products[0]
        .model_copy(
            update={
                "product_url": "https://example.com/" + "x" * 20_000,
            }
        )
    )
    fake = FakeStructuredModel({})
    selector = OpenRouterProductCreativeSelector("configured-model", "UNUSED", 1, fake)
    with pytest.raises(ValueError, match="prompt limit"):
        selector.select_product_creative(product, state["opportunities"])
    assert fake.calls == 0
