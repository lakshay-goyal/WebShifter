"""Where seo-fix writes, all under `<client>/context/seo/` (spec A2 layout)."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


def _context_seo(root: Path) -> Path:
    try:
        from seo_agents.shared.workflow_support.output_layout import OutputLayout  # type: ignore[import-not-found]
        layout = OutputLayout(root)
        for name in ('context_seo', 'seo_dir', 'root_dir', 'base'):
            value = getattr(layout, name, None)
            if isinstance(value, (str, Path)):
                return Path(value)
    except Exception:  # noqa: BLE001 - optional; computed locally when absent
        pass
    return root / 'context' / 'seo'


@dataclass(frozen=True)
class FixPaths:
    root: Path
    seo: Path

    @classmethod
    def for_root(cls, root: Path) -> 'FixPaths':
        root = Path(root).resolve()
        return cls(root, _context_seo(root))

    @property
    def ledger(self) -> Path:
        return self.seo / 'fix-ledger.json'

    @property
    def summary(self) -> Path:
        return self.seo / 'fix-summary.md'

    @property
    def config(self) -> Path:
        return self.seo / 'fix.config.json'

    @property
    def default_report(self) -> Path:
        return self.seo / 'report.json'

    @property
    def changes_json(self) -> Path:
        return self.seo / 'changes.json'

    def backups(self, run_id: str) -> Path:
        return self.seo / 'fix-backups' / run_id

    @property
    def admin_migration(self) -> Path:
        return self.seo / 'admin-migration'

    def rel(self, path: Path) -> str:
        try:
            return Path(path).resolve().relative_to(self.root).as_posix()
        except ValueError:
            return str(path)
