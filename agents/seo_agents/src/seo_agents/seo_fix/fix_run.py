"""FixRun: preflight, branch, apply approved changes, run the client's checks, roll back only what broke them.

Nothing is committed, pushed, stashed or reset; rollback restores the saved pre-images, never through git.
"""

from __future__ import annotations

import json
import shutil
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

from seo_agents.seo_fix import _runner, client_checks
from seo_agents.seo_fix.approved_changes import InvalidReport, load_approved_changes
from seo_agents.seo_fix.change_schema import FixChange
from seo_agents.seo_fix.fix_ledger import FixLedger
from seo_agents.seo_fix.git_preflight import GitPreflight, PreflightRefused, git
from seo_agents.seo_fix.paths import FixPaths
from seo_agents.seo_fix.snippet_applier import OK_STATUSES, SnippetApplier, atomic_write

try:
    from seo_agents.shared.errors.exit_codes import EXIT_OK  # noqa: F401
except Exception:  # noqa: BLE001
    EXIT_OK = 0
try:
    from seo_agents.shared.errors.exit_codes import EXIT_INVALID_INPUT
except Exception:  # noqa: BLE001
    EXIT_INVALID_INPUT = 2
try:
    from seo_agents.shared.errors.exit_codes import EXIT_PARTIAL  # type: ignore[attr-defined]
except Exception:  # noqa: BLE001
    EXIT_PARTIAL = 4

PARTIAL_STATUSES = frozenset({'conflict', 'stale', 'rolled_back'})
LAST_LINE = ('Nothing was committed or pushed. Review with `git diff`; discard with '
             '`git switch - && git branch -D {branch}` after reverting the files')


@dataclass
class FixResult:
    exit_code: int
    result: dict[str, Any] = field(default_factory=dict)
    message: str = ''


class FixRun:
    def __init__(self, root: Path | str, *, report: Path | str | None = None, only: list[str] | None = None,
                 allow_dirty: bool = False, dry_run: bool = False, no_checks: bool = False,
                 with_runtime: bool = False, now: datetime | None = None,
                 runner: Callable[..., _runner.CmdResult] | None = None) -> None:
        self.paths = FixPaths.for_root(Path(root))
        self.report = Path(report) if report else None
        self.only = only
        self.allow_dirty = allow_dirty
        self.dry_run = dry_run
        self.no_checks = no_checks
        self.with_runtime = with_runtime
        self.now = now or datetime.now()
        self.runner = runner

    # ------------------------------------------------------------------ main
    def execute(self) -> FixResult:
        root = self.paths.root
        if not root.is_dir():
            return FixResult(EXIT_INVALID_INPUT, message=f'not a directory: {root}')
        try:
            # A dry run changes nothing, so a dirty tree is reported per change (conflict: dirty-file), not refused.
            pre = GitPreflight.run(root, self.allow_dirty or self.dry_run, dry_run=True, now=self.now)
        except PreflightRefused as exc:
            return FixResult(EXIT_INVALID_INPUT, message=str(exc))
        report = self._report_path()
        try:
            changes = load_approved_changes(report, self.only, root=root)
        except InvalidReport as exc:
            return FixResult(EXIT_INVALID_INPUT, message=str(exc))
        if self.only:
            missing = sorted(set(self.only) - {c.id for c in changes})
            if missing:
                return FixResult(EXIT_INVALID_INPUT, message=f'--only ids not in the report: {", ".join(missing)}')
        if not self.dry_run:
            try:
                pre.branch = GitPreflight.create_branch(root, self.now)
            except PreflightRefused as exc:
                return FixResult(EXIT_INVALID_INPUT, message=str(exc))

        run_id = self._run_id()
        self.applier = SnippetApplier(self.paths, run_id, dirty_at_start=pre.dirty_at_start, dry_run=self.dry_run,
                                      runner=self.runner)
        ledger_path = self.paths.seo / 'fix-ledger.dry-run.json' if self.dry_run else self.paths.ledger
        self.ledger = FixLedger(ledger_path, {
            'run_id': run_id, 'branch': pre.branch, 'base_commit': pre.base_commit,
            'start_branch': pre.start_branch, 'dirty_at_start': pre.dirty_at_start,
            'report': self.paths.rel(report), 'dry_run': self.dry_run})
        self.by_id = {c.id: c for c in changes}
        self.applied_order: dict[str, list[str]] = {}

        self._apply_all(changes)
        if not (self.no_checks or self.dry_run):
            self._check_and_roll_back()
        else:
            self.ledger.set('checks', [{'status': 'skipped', 'reason': 'dry-run' if self.dry_run else 'no-checks'}])

        status = git(root, 'status', '--porcelain', '--untracked-files=all', '--', '.')
        self.ledger.data['git_status'] = [line for line in status.stdout.splitlines() if line.strip()]
        if self.dry_run:
            # what this fix would change, not the owner's pre-existing uncommitted diff
            self.ledger.data['diff_stat'] = self.applier.proposed_diff_stat()
        else:
            diff = git(root, 'diff', '--stat', '--', '.')
            self.ledger.data['diff_stat'] = diff.stdout.strip().splitlines()[-1].strip() if diff.stdout.strip() else ''
        exit_code = EXIT_PARTIAL if self._partial() else EXIT_OK
        self.ledger.data['exit_code'] = exit_code
        self.ledger.flush()
        if not self.dry_run:
            atomic_write(self.paths.summary, self._summary().encode('utf-8'))
        return FixResult(exit_code, dict(self.ledger.data))

    # --------------------------------------------------------------- helpers
    def _report_path(self) -> Path:
        if self.report:
            return self.report if self.report.is_absolute() else (self.paths.root / self.report)
        if not self.paths.default_report.exists() and self.paths.changes_json.exists():
            return self.paths.changes_json
        return self.paths.default_report

    def _run_id(self) -> str:
        base = self.now.strftime('%Y%m%d-%H%M')
        run_id, n = base, 1
        while self.paths.backups(run_id).exists():
            n += 1
            run_id = f'{base}-{n}'
        return run_id

    def _apply_one(self, change: FixChange) -> dict[str, Any]:
        outcome = self.applier.apply(change)
        entry = {'op': change.op, **outcome.as_dict()}
        if outcome.status == 'applied' and change.id in self.applier.preimages:
            for rel, _ in self.applier.preimages[change.id]:
                order = self.applied_order.setdefault(rel, [])
                if change.id not in order:
                    order.append(change.id)
        return entry

    def _apply_all(self, changes: list[FixChange]) -> None:
        pending = list(changes)
        done: dict[str, str] = {}
        while pending:
            progressed = False
            for change in list(pending):
                deps = change.depends_on
                if any(d in self.by_id and d not in done for d in deps):
                    continue
                pending.remove(change)
                progressed = True
                blocked = next((d for d in deps if d not in self.by_id or done.get(d) not in OK_STATUSES), None)
                if blocked is not None:
                    why = 'not-approved' if blocked not in self.by_id else done.get(blocked)
                    entry = {'op': change.op, 'status': 'skipped', 'reason': f'dependency:{blocked}:{why}',
                             'file': change.file}
                else:
                    entry = self._apply_one(change)
                done[change.id] = entry['status']
                self.ledger.record(change.id, entry)
            if not progressed:
                for change in pending:
                    done[change.id] = 'conflict'
                    self.ledger.record(change.id, {'op': change.op, 'status': 'conflict',
                                                   'reason': 'dependency-cycle', 'file': change.file})
                break

    def _changed_files(self) -> list[str]:
        return [f for f, ids in self.applied_order.items() if ids]

    def _run(self, specs: list[client_checks.CheckSpec]) -> list[client_checks.CheckResult]:
        return client_checks.run_checks(self.paths.root, specs, self._changed_files(), runner=self.runner)

    def _full_specs(self) -> list[client_checks.CheckSpec]:
        return client_checks.detect_checks(self.paths.root, self._changed_files(), with_runtime=self.with_runtime,
                                           config_path=self.paths.config, runner=self.runner)

    def _restore_file(self, rel: str) -> None:
        """Back to the state before this run's first change to the file."""
        ids = self.applied_order.get(rel) or []
        if ids:
            self.applier.restore(ids[0])

    def _reapply_file(self, rel: str, specs: list[client_checks.CheckSpec] | None) -> None:
        """Reapply the file's changes one at a time; with `specs`, check after each and roll back failures."""
        ids = list(self.applied_order.get(rel) or [])
        self.applied_order[rel] = []
        for cid in ids:
            change = self.by_id[cid]
            entry = self._apply_one(change)
            if entry['status'] != 'applied':
                self.ledger.update(cid, **{k: entry.get(k) for k in ('status', 'reason', 'method', 'backup')})
                continue
            if specs is None:
                continue
            results = self._run(specs)
            if client_checks.checks_failed(results):
                self.applier.restore(cid)
                self.applied_order[rel].remove(cid)
                self.ledger.update(cid, status='rolled_back', error=client_checks.first_error_line(results),
                                   checks='failed')

    def _fast_specs(self, rel: str, full: list[client_checks.CheckSpec]) -> list[client_checks.CheckSpec]:
        fast = client_checks.fast_checks_for(self.paths.root, rel, full)
        if not fast or all(shutil.which(spec.cmd[0]) is None for spec in fast):
            return full
        return fast

    def _check_and_roll_back(self) -> None:
        full = self._full_specs()
        if not self._changed_files() or not full:
            results = self._run(full) if full else []
            self.ledger.set('checks', [r.as_dict() for r in results])
            self._mark_checks(results)
            return
        first = self._run(full)
        self.ledger.set('checks_initial', [r.as_dict() for r in first])
        if client_checks.checks_failed(first):
            named = sorted({f for r in first if r.status == 'failed' for f in r.files})
            if not named:
                named = self._isolate(full)
            for rel in named:
                fast = self._fast_specs(rel, full)
                self._restore_file(rel)
                if client_checks.checks_failed(self._run(fast)):
                    self._reapply_file(rel, None)        # fails without our edits too: not ours to roll back
                    continue
                self._reapply_file(rel, fast)
            final = self._run(self._full_specs())
        else:
            final = first
        self.ledger.set('checks', [r.as_dict() for r in final])
        self._mark_checks(final)

    def _isolate(self, full: list[client_checks.CheckSpec]) -> list[str]:
        """No file named: revert every file, then re-add one file group at a time to find the ones that fail."""
        files = self._changed_files()
        for rel in files:
            self._restore_file(rel)
        if client_checks.checks_failed(self._run(full)):
            for rel in files:
                self._reapply_file(rel, None)
            return []                                   # failing before our edits: nothing to isolate
        culprits: list[str] = []
        for rel in files:
            self._reapply_file(rel, None)
            if client_checks.checks_failed(self._run(full)):
                culprits.append(rel)
                self._restore_file(rel)                 # keep it out while the next groups are tried
        return culprits

    def _mark_checks(self, results: list[client_checks.CheckResult]) -> None:
        if not results:
            verdict = 'unavailable'
        elif client_checks.checks_failed(results):
            verdict = 'failed'
        elif all(r.status == 'unavailable' for r in results):
            verdict = 'unavailable'
        else:
            verdict = 'passed'
        for cid, entry in self.ledger.changes.items():
            if entry.get('status') == 'applied':
                entry['checks'] = verdict
        self.ledger.flush()

    def _partial(self) -> bool:
        for entry in self.ledger.changes.values():
            if entry.get('status') in PARTIAL_STATUSES:
                return True
            if entry.get('status') == 'skipped' and entry.get('reason') != 'platform':
                return True
        return any(c.get('status') == 'failed' for c in self.ledger.data.get('checks', []))

    def _summary(self) -> str:
        data = self.ledger.data
        branch = data.get('branch') or '<branch>'
        code = [line for line in data.get('git_status', []) if not line[3:].lstrip('"').startswith('context/seo/')]
        lines = [f'# seo-fix run {data["run_id"]}', '',
                 f'- Branch: `{branch}` (from `{data.get("start_branch") or "detached HEAD"}` at '
                 f'`{data.get("base_commit")}`)',
                 f'- Report: `{data.get("report")}`', f'- Diff: {data.get("diff_stat") or "no tracked changes"}', '',
                 '## Changes', '', '| id | status | method / reason | file |', '|---|---|---|---|']
        for cid, entry in data['changes'].items():
            detail = entry.get('method') or entry.get('reason') or ''
            if entry.get('error'):
                detail = f'{detail}; {entry["error"]}'
            lines.append(f'| `{cid}` | {entry.get("status")} | {detail} | `{entry.get("file") or ""}` |')
        lines += ['', '## Checks', '']
        for check in data.get('checks', []):
            lines.append(f'- {check.get("name", "checks")}: {check.get("status")}'
                         + (f' ({check["seconds"]}s)' if 'seconds' in check else ''))
        lines += ['', '## Code changes (outside context/seo/)', '']
        lines += [f'    {line}' for line in code] or ['    (none)']
        lines += ['', LAST_LINE.format(branch=branch), '']
        return '\n'.join(lines)


def result_json(result: FixResult) -> str:
    return json.dumps(result.result or {'error': result.message, 'exit_code': result.exit_code}, indent=2,
                      ensure_ascii=False)
