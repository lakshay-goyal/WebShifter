"""Openai structured client."""

from __future__ import annotations

import re


class ModelInputPrivacyRedactor:
    """Remove obvious contact data and credential-shaped tokens from model queries."""

    def redact_private_data_from_model_input(self, query: str) -> str:
        if not query.strip() or len(query) > 2000:
            raise ValueError("A non-empty query of at most 2000 characters is required")
        query = re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", "[email removed]", query)
        query = re.sub(r"(?<!\w)\+?\d[\d ()-]{8,}\d(?!\w)", "[phone removed]", query)
        return re.sub(r"\b(?:sk-|Bearer\s+)[A-Za-z0-9_-]{12,}", "[credential removed]", query)


class SchemaBoundOpenAIClientFactory:
    """Construct a schema-bound OpenAI client without installing tools or actions."""

    @staticmethod
    def create_schema_bound_openai_client(model: str, api_key: str, schema, client=None):
        if client is None:
            from langchain_openai import ChatOpenAI

            client = ChatOpenAI(
                model=model,
                api_key=api_key,
                max_completion_tokens=600,
                timeout=45,
                max_retries=1,
                store=False,
            )
        return client.with_structured_output(schema, method="json_schema", strict=True)
