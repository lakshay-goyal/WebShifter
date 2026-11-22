"""Validated model base."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class ValidatedDataModel(BaseModel):
    """Base for validated records; reject unknown fields so integration mistakes fail clearly."""

    model_config = ConfigDict(extra="forbid")
