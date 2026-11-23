#!/usr/bin/env python3
"""Offline SQLite backup/restore. Restore into a NEW volume, then switch the app."""
import argparse, os, sqlite3
from pathlib import Path

def copy_database(source, target):
    source, target = Path(source).resolve(), Path(target).resolve()
    if not source.is_file():
        raise ValueError('Source database does not exist')
    if target.exists():
        raise ValueError('Refusing to overwrite an existing database; restore to a new volume')
    target.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive file creation prevents accidentally replacing another backup.
    fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.close(fd)
    try:
        with sqlite3.connect(source.as_uri() + '?mode=ro', uri=True) as src, sqlite3.connect(target) as dst:
            if src.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise ValueError('Source database integrity check failed')
            src.backup(dst)
            if dst.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise ValueError('Copied database integrity check failed')
    except Exception:
        target.unlink(missing_ok=True)
        raise

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=['backup', 'restore'])
    parser.add_argument('--source', required=True)
    parser.add_argument('--target', required=True)
    args = parser.parse_args()
    copy_database(args.source, args.target)
    print(f'{args.operation}: verified copy created (keep backups encrypted and access restricted)')
