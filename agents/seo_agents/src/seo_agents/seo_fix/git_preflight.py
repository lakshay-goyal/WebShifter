"""Git preflight and the git guard: seo-fix reads git state and creates one branch, nothing else.

Only the subcommands in ALLOWED_GIT ever run (`rev-parse`, `status --porcelain`, `branch --show-current`,
`show-ref`, `switch -c`, `diff --stat`). `add`, `commit`, `push`, `stash`, `reset`, `checkout` and friends raise
GitGuardError before a process starts.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from seo_agents.seo_fix import _runner

ALLOWED_GIT = frozenset({'rev-parse', 'status', 'branch', 'show-ref', 'switch', 'diff'})
# per-subcommand flags we allow; anything that could mutate refs or the index is refused
_BRANCH_FLAGS = {'--show-current'}
_SWITCH_FLAGS = {'-c'}
GIT_TIMEOUT = 60
SEO_OUTPUT_PREFIX = 'context/seo/'


class GitGuardError(RuntimeError):
    pass


class PreflightRefused(Exception):
    """seo-fix must not run here (exit 2)."""


def guard_git_args(args: list[str]) -> None:
    if not args or args[0] not in ALLOWED_GIT:
        raise GitGuardError(f'git subcommand not allowed: {args[:1]}')
    sub, rest = args[0], args[1:]
    if sub == 'branch' and (not rest or any(a not in _BRANCH_FLAGS for a in rest)):
        raise GitGuardError('only `git branch --show-current` is allowed')
    if sub == 'switch' and (len(rest) != 2 or rest[0] not in _SWITCH_FLAGS):
        raise GitGuardError('only `git switch -c <branch>` is allowed')


def git(root: Path, *args: str, timeout: int = GIT_TIMEOUT) -> _runner.CmdResult:
    """Run one guarded git command in `root`."""
    argv = list(args)
    guard_git_args(argv)
    return _runner.run(['git', *argv], cwd=root, timeout=timeout, use_shared=False)


@dataclass
class PreflightResult:
    toplevel: Path
    prefix: str                       # root relative to the repo toplevel ('' or 'clients/x/')
    base_commit: str
    start_branch: str
    dirty_at_start: list[str] = field(default_factory=list)
    branch: str | None = None


def _porcelain_paths(stdout: str, prefix: str) -> list[str]:
    paths: list[str] = []
    for line in stdout.splitlines():
        if len(line) < 4:
            continue
        path = line[3:]
        if ' -> ' in path:
            path = path.split(' -> ', 1)[1]
        path = path.strip().strip('"')
        if prefix and path.startswith(prefix):
            path = path[len(prefix):]
        if path.startswith(SEO_OUTPUT_PREFIX):
            continue                     # seo-fix's own outputs never make the tree dirty
        paths.append(path)
    return paths


def dirty_paths(root: Path, prefix: str = '') -> list[str]:
    result = git(root, 'status', '--porcelain', '--untracked-files=all', '--', '.')
    return _porcelain_paths(result.stdout, prefix) if result.ok else []


class GitPreflight:
    @staticmethod
    def branch_name(now: datetime) -> str:
        return f'seo/enhancement-{now.strftime("%Y%m%d-%H%M")}'

    @classmethod
    def run(cls, root: Path, allow_dirty: bool, *, dry_run: bool = False,
            now: datetime | None = None) -> PreflightResult:
        root = Path(root).resolve()
        top = git(root, 'rev-parse', '--show-toplevel')
        if not top.ok:
            raise PreflightRefused('seo-fix needs a git repository')
        prefix = git(root, 'rev-parse', '--show-prefix').stdout.strip()
        head = git(root, 'rev-parse', '--short', 'HEAD')
        if not head.ok:
            raise PreflightRefused('seo-fix needs a repository with at least one commit')
        start_branch = git(root, 'branch', '--show-current').stdout.strip()
        dirty = dirty_paths(root, prefix)
        if dirty and not allow_dirty:
            listed = '\n'.join(f'  {p}' for p in dirty[:20])
            more = f'\n  ... and {len(dirty) - 20} more' if len(dirty) > 20 else ''
            raise PreflightRefused(f'the working tree is dirty; commit or stash first, or pass --allow-dirty:\n'
                                   f'{listed}{more}')
        result = PreflightResult(Path(top.stdout.strip()), prefix, head.stdout.strip(), start_branch, dirty)
        if not dry_run:
            result.branch = cls.create_branch(root, now)
        return result

    @classmethod
    def create_branch(cls, root: Path, now: datetime | None = None) -> str:
        """`git switch -c seo/enhancement-<ts>` from HEAD, with -2, -3 ... when the name is taken."""
        base = cls.branch_name(now or datetime.now())
        name, n = base, 1
        while git(root, 'show-ref', '--verify', '--quiet', f'refs/heads/{name}').ok:
            n += 1
            name = f'{base}-{n}'
        switched = git(root, 'switch', '-c', name)
        if not switched.ok:
            raise PreflightRefused(f'could not create branch {name}: {switched.output.strip()}')
        return name
