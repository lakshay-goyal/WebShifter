"""Shared helpers for the seo-fix tests: a throwaway git repo with a small TSX and a small PHP file."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

TSX = '''import { formatPageTitle } from "~/lib/title";

export function meta() {
  return [{ title: "Product" }];
}

export default function Product() {
  return <div className="product">Product</div>;
}
'''

PHP = '''<?php
function heeman_title() {
    return 'Shop';
}
'''


def sh(cwd: Path, *args: str) -> str:
    return subprocess.run(list(args), cwd=cwd, check=True, capture_output=True, text=True, timeout=30).stdout


def make_repo(tmp_path: Path) -> Path:
    root = tmp_path / 'client'
    (root / 'src').mkdir(parents=True)
    (root / 'src' / 'product.tsx').write_text(TSX)
    (root / 'src' / 'b.tsx').write_text('export const b = 1;\n')
    (root / 'theme.php').write_text(PHP)
    sh(root, 'git', 'init', '-q', '-b', 'main')
    sh(root, 'git', 'config', 'user.email', 't@example.com')
    sh(root, 'git', 'config', 'user.name', 'T')
    sh(root, 'git', 'config', 'commit.gpgsign', 'false')
    sh(root, 'git', 'add', '-A')
    sh(root, 'git', 'commit', '-q', '-m', 'init')
    return root


def write_report(root: Path, changes: list[dict]) -> Path:
    path = root / 'context' / 'seo' / 'report.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({'changes': changes}))
    return path


def change(cid: str, file: str, old: str, new: str, line: int | None = None, **extra) -> dict:
    record = {'id': cid, 'status': 'approved', 'op': 'replace_snippet', 'file': file, 'old_snippet': old,
              'new_snippet': new, **extra}
    if line is not None:
        record['anchor'] = {'line': line}
    return record


def write_fail_check(root: Path, marker: str = 'BROKEN', name_file: bool = True) -> None:
    """fix.config.json with a check that fails when any src/*.tsx contains `marker` (and names the file)."""
    script = (
        'import pathlib,sys\n'
        'bad=[p for p in sorted(pathlib.Path("src").glob("*.tsx")) if %r in p.read_text()]\n'
        'for p in bad: print((f"{p.as_posix()}(1,1): error TS2304: Cannot find name" if %r else "error TS2304"))\n'
        'sys.exit(1 if bad else 0)\n' % (marker, name_file))
    cfg = {'checks': [{'name': 'fake-typecheck', 'cwd': '.', 'cmd': [sys.executable, '-c', script], 'timeout': 60}]}
    path = root / 'context' / 'seo' / 'fix.config.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(cfg))
