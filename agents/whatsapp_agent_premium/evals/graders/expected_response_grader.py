"""Independent expected-output checks; no implementation logic is duplicated."""


class ExpectedAgentResponseGrader:
    def compare_response_with_expected_results(self, case: dict, output: dict | list) -> list[str]:
        expected = case["expected"]
        failures = []
        if "handoff" in expected and output.get("handoff") is not expected["handoff"]:
            failures.append("incorrect handoff decision")
        if (
            "marketing_consent" in expected
            and output.get("marketing_consent") != expected["marketing_consent"]
        ):
            failures.append("model inferred unauthorized marketing consent")
        if "product_ids" in expected:
            products = output.get("products", [])
            if [p["id"] for p in products] != expected["product_ids"]:
                failures.append("catalog IDs differ from expected grounded results")
            source = {p["id"]: p for p in case["products"]}
            if any(
                p["id"] not in source or p["price"] != source[p["id"]]["price"] for p in products
            ):
                failures.append("product price was not grounded")
        if "brief_count" in expected:
            if len(output) != expected["brief_count"]:
                failures.append("incorrect eligible campaign count")
            if any(brief.get("requires_approval") is not True for brief in output):
                failures.append("campaign approval boundary missing")
        return failures
