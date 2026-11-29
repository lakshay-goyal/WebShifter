"""`context/seo/fix-ledger.json`: rewritten after every change, so a crash leaves an accurate record."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from seo_agents.seo_fix.snippet_applier import atomic_write


class FixLedger:
    def __init__(self, path: Path, header: dict[str, Any]) -> None:
        self.path = Path(path)
        self.data: dict[str, Any] = {**header, 'changes': {}, 'checks': []}

    @property
    def changes(self) -> dict[str, dict[str, Any]]:
        return self.data['changes']

    def record(self, change_id: str, entry: dict[str, Any]) -> None:
        self.changes[change_id] = {k: v for k, v in entry.items() if v is not None}
        self.flush()

    def update(self, change_id: str, **fields: Any) -> None:
        entry = self.changes.setdefault(change_id, {})
        for key, value in fields.items():
            if value is None:
                entry.pop(key, None)
            else:
                entry[key] = value
        self.flush()

    def set(self, key: str, value: Any) -> None:
        self.data[key] = value
        self.flush()

    def flush(self) -> None:
        atomic_write(self.path, (json.dumps(self.data, indent=2, ensure_ascii=False) + '\n').encode('utf-8'))
