import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from pinterest_agent.application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from pinterest_agent.domain_models.pinterest_configuration_models import (
    PinterestLaunchConfiguration,
)

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"
NOW = datetime(2026, 11, 22, 1, tzinfo=UTC)


@pytest.fixture
def configuration(tmp_path):
    data = json.loads((EXAMPLES / "merchant-config.json").read_text())
    for filename in ("merchant-catalog.json", "keyword-research.json"):
        (tmp_path / filename).write_text((EXAMPLES / filename).read_text())
    data["catalog_path"] = str(tmp_path / "merchant-catalog.json")
    data["research_path"] = str(tmp_path / "keyword-research.json")
    data["output_directory"] = str(tmp_path / "handoff")
    data["publishing_database_path"] = str(tmp_path / "publishing.sqlite3")
    return PinterestLaunchConfiguration.model_validate(data)


@pytest.fixture
def application(configuration):
    return PinterestLaunchApplicationFactory(configuration).build_application()


@pytest.fixture
def prepared_pin(application):
    return application.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
