"""OutputLayout: where every report of one client lives, under one root (default `<client>/context/seo/`).

    exploration/, site_model/, repo_context.json   explore
    keywords/                                      keywords
    onpage/                                        onpage
    offpage/                                       offpage (opt-in)
    performance/index.{json,md}                    performance report
    report.json, report.md                         merged approved-change list (read by seo-fix)
    admin-migration/                               migration files (never run)
    tasks/, answers/, tasks/_prompts/              harness LLM provider
    runs/<YYYYMMDD-HHMMSS>-<run_id>/               run log JSONL + evaluation/ (SEO_RUN_LOG_DIR)
    fix-ledger.json, fix-backups/<ts>/             seo-fix
    manifest.json                                  the last `seo-agents local` run

output_root_for(repo_path, override) picks the root: `--out`, then SEO_OUTPUT_DIR, then `<repo>/context/seo`.
"""

from __future__ import annotations

from pathlib import Path

from seo_agents.utils.config import setting_text

DEFAULT_RELATIVE_ROOT = Path('context') / 'seo'


def output_root_for(repo_path, override=None, *, environment=None) -> Path:
    """The absolute output root: `override` (the --out flag), else SEO_OUTPUT_DIR, else `<repo>/context/seo`.
    A relative override is resolved against the current directory."""
    chosen = override or setting_text('SEO_OUTPUT_DIR', empty_means_default=True, environment=environment)
    if chosen:
        return Path(chosen).expanduser().resolve()
    return (Path(repo_path).expanduser().resolve() / DEFAULT_RELATIVE_ROOT)


class OutputLayout:
    """Named paths under one output root. Nothing is created until a writer creates it."""

    def __init__(self, root):
        self.root = Path(root)

    @classmethod
    def for_repo(cls, repo_path, override=None):
        return cls(output_root_for(repo_path, override))

    @property
    def reports_dir(self) -> Path:
        return self.root

    @property
    def exploration_dir(self) -> Path:
        return self.root / 'exploration'

    @property
    def site_model_dir(self) -> Path:
        return self.root / 'site_model'

    @property
    def repo_context_path(self) -> Path:
        return self.root / 'repo_context.json'

    @property
    def keywords_dir(self) -> Path:
        return self.root / 'keywords'

    @property
    def onpage_dir(self) -> Path:
        return self.root / 'onpage'

    @property
    def offpage_dir(self) -> Path:
        return self.root / 'offpage'

    @property
    def performance_dir(self) -> Path:
        return self.root / 'performance'

    @property
    def report_json_path(self) -> Path:
        return self.root / 'report.json'

    @property
    def report_md_path(self) -> Path:
        return self.root / 'report.md'

    @property
    def tasks_dir(self) -> Path:
        return self.root / 'tasks'

    @property
    def answers_dir(self) -> Path:
        return self.root / 'answers'

    @property
    def prompts_dir(self) -> Path:
        return self.tasks_dir / '_prompts'

    @property
    def runs_dir(self) -> Path:
        return self.root / 'runs'

    @property
    def migration_dir(self) -> Path:
        return self.root / 'admin-migration'

    @property
    def ledger_path(self) -> Path:
        return self.root / 'fix-ledger.json'

    @property
    def backups_dir(self) -> Path:
        return self.root / 'fix-backups'

    @property
    def manifest_path(self) -> Path:
        return self.root / 'manifest.json'

    @property
    def summary_path(self) -> Path:
        return self.root / 'summary.md'

    @property
    def trend_path(self) -> Path:
        """One row per run's scorecard (append-only; the scorecard itself is runs/<ts>/scorecard.json)."""
        return self.root / 'trend.csv'

    @property
    def feedback_path(self) -> Path:
        """Append-only decisions on change ids (engine, host, owner, inferred)."""
        return self.root / 'feedback.jsonl'

    @property
    def feedback_dir(self) -> Path:
        """feedback/<change id>.diff excerpts of changes the owner edited after they were applied."""
        return self.root / 'feedback'

    @property
    def learnings_path(self) -> Path:
        """The client's lessons: free text plus fenced json rules (owner-editable)."""
        return self.root / 'learnings.md'

    @property
    def retro_dir(self) -> Path:
        """retro/<ts>/packet.json and result.json of `seo-agents retro`."""
        return self.root / 'retro'

    def __repr__(self):
        return 'OutputLayout(' + repr(str(self.root)) + ')'
