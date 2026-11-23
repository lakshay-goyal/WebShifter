import json
from pathlib import Path

from pinterest_agent.domain_models.merchant_catalog_models import KeywordOpportunity


class JsonKeywordEvidenceReader:
    def __init__(self, research_path: Path):
        self.research_path = research_path

    def read_keyword_opportunities(self) -> list[KeywordOpportunity]:
        if self.research_path.stat().st_size > 1_000_000:
            raise ValueError("Research export exceeds 1 MB")
        values = json.loads(self.research_path.read_text())
        if len(values) > 500:
            raise ValueError("Research export exceeds 500 opportunities")
        return [KeywordOpportunity.model_validate(value) for value in values]
