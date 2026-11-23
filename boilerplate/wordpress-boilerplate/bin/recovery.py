#!/usr/bin/env python3
"""Private local backup and recovery drill. Never restores into an existing database."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import subprocess
import tarfile
import time

MAX_SQL = 512 * 1024 * 1024


def command(args, *, cwd=None, data=None):
    result = subprocess.run(args, cwd=cwd, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        # Subprocess diagnostics can contain SQL, database names or credentials.
        raise RuntimeError(f'{args[0]} operation failed (exit {result.returncode}); inspect the isolated local runtime privately.')
    return result.stdout


def digest(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest() if hasattr(hashlib, 'file_digest') else hashlib.sha256(stream.read()).hexdigest()


def new_target(path):
    path = Path(path)
    if path.exists() or path.is_symlink():
        raise ValueError('Target must be a NEW path; existing directories are never overwritten.')
    return path.resolve()


def backup(root, destination):
    root = Path(root).resolve()
    destination = new_target(destination)
    compose = ['docker', 'compose', 'exec', '-T', 'wordpress', 'wp', '--allow-root']
    environment = command(compose + ['eval', 'echo wp_get_environment_type();'], cwd=root).decode().strip()
    if environment != 'development':
        raise ValueError('This recovery tool is for local development fixtures only.')
    prefix = command(compose + ['db', 'prefix'], cwd=root).decode().strip()
    if not re.fullmatch(r'[A-Za-z0-9_]+', prefix):
        raise ValueError('Unsupported database prefix.')
    title = command(compose + ['option', 'get', 'blogname'], cwd=root)
    # --skip-ssl is limited to this development-only, local Compose database.
    sql = command(compose + ['db', 'export', '-', '--add-drop-table', '--skip-ssl'], cwd=root)
    if len(sql) > MAX_SQL:
        raise ValueError('Database exceeds the 512 MiB local-drill limit; use a streaming production backup tool.')
    uploads = root / 'wordpress/site/web/app/uploads'
    if uploads.is_symlink(): raise ValueError('Uploads root must not be a symlink.')
    source_files = sorted(uploads.rglob('*')) if uploads.exists() else []
    if any(path.is_symlink() for path in source_files):
        raise ValueError('Uploads contain symlinks; resolve their ownership before backing up.')
    destination.mkdir(parents=True, mode=0o700)
    os.chmod(destination, 0o700)
    with gzip.open(destination / 'database.sql.gz', 'wb') as stream:
        stream.write(sql)
    with tarfile.open(destination / 'uploads.tar.gz', 'w:gz') as archive:
        for path in source_files:
            archive.add(path, arcname=path.relative_to(uploads).as_posix(), recursive=False)
    manifest = {
        'schema_version': 1, 'kind': 'local-development-recovery',
        'database_prefix': prefix, 'site_title_sha256': hashlib.sha256(title).hexdigest(),
        'files': {name: digest(destination / name) for name in ['database.sql.gz', 'uploads.tar.gz']},
    }
    (destination / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    for path in destination.iterdir(): os.chmod(path, 0o600)
    validate(destination)
    return {'outcome': 'passed', 'operation': 'backup', 'artifact_count': 2}


def validate(bundle):
    bundle = Path(bundle)
    if bundle.is_symlink(): raise ValueError('Backup directory must not be a symlink.')
    manifest_path = bundle / 'manifest.json'
    if manifest_path.is_symlink(): raise ValueError('Manifest must not be a symlink.')
    manifest = json.loads(manifest_path.read_text())
    if manifest.get('schema_version') != 1 or set(manifest.get('files', {})) != {'database.sql.gz', 'uploads.tar.gz'}:
        raise ValueError('Unsupported or incomplete backup manifest.')
    if not re.fullmatch(r'[A-Za-z0-9_]+', manifest.get('database_prefix', '')) or not re.fullmatch(r'[a-f0-9]{64}', manifest.get('site_title_sha256', '')):
        raise ValueError('Invalid recovery readback contract.')
    for name, expected in manifest['files'].items():
        path = bundle / name
        if path.is_symlink() or not path.is_file() or digest(path) != expected:
            raise ValueError('Backup integrity check failed; no target was modified.')
    try:
        with gzip.open(bundle / 'database.sql.gz', 'rb') as stream: sql = stream.read(MAX_SQL + 1)
        if len(sql) > MAX_SQL: raise ValueError('Database exceeds the local-drill size limit.')
        names = []
        with tarfile.open(bundle / 'uploads.tar.gz', 'r:gz') as archive:
            for member in archive:
                name = PurePosixPath(member.name)
                if name.is_absolute() or '..' in name.parts or '\\' in member.name or not (member.isfile() or member.isdir()) or member.name in names:
                    raise ValueError('Unsafe or duplicate upload archive path; no target was modified.')
                names.append(member.name)
    except (OSError, tarfile.TarError) as exc:
        raise ValueError('Corrupt backup archive; no target was modified.') from exc
    return manifest, sql, names


def restore(bundle, destination):
    destination = new_target(destination)
    manifest, sql, names = validate(bundle)  # Complete validation precedes all writes/Docker calls.
    destination.mkdir(parents=True, mode=0o700)
    os.chmod(destination, 0o700)
    container = 'agency-recovery-' + secrets.token_hex(6)
    env_file = destination / '.recovery.env'
    env_file.write_text('MARIADB_ROOT_PASSWORD=' + secrets.token_urlsafe(32) + '\nMARIADB_DATABASE=wordpress\n')
    os.chmod(env_file, 0o600)
    database = destination / 'database'; database.mkdir(mode=0o700)
    started = False
    try:
        command(['docker', 'run', '-d', '--network', 'none', '--name', container, '--env-file', str(env_file), '-v', f'{database}:/var/lib/mysql', 'mariadb:10.11'])
        started = True
        deadline = time.monotonic() + 60
        while True:
            result = subprocess.run(['docker', 'exec', container, 'healthcheck.sh', '--connect', '--innodb_initialized'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if result.returncode == 0: break
            if time.monotonic() >= deadline: raise RuntimeError('New recovery database did not become ready.')
            time.sleep(1)
        mysql = ['docker', 'exec', '-i', container, 'sh', '-c', 'exec mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" --skip-ssl --batch --skip-column-names wordpress']
        command(mysql, data=sql)
        probe = f"SELECT option_value FROM `{manifest['database_prefix']}options` WHERE option_name='blogname';\n".encode()
        title = command(mysql, data=probe)
        if hashlib.sha256(title).hexdigest() != manifest['site_title_sha256']:
            raise RuntimeError('Restored database readback differs from the backup contract.')
        uploads = destination / 'uploads'; uploads.mkdir(mode=0o700)
        verified_files = 0
        with tarfile.open(Path(bundle) / 'uploads.tar.gz', 'r:gz') as archive:
            for member in archive:
                name = PurePosixPath(member.name)
                if name.is_absolute() or '..' in name.parts or '\\' in member.name or not (member.isfile() or member.isdir()) or member.name not in names:
                    raise ValueError('Upload archive changed during recovery.')
                target = uploads / member.name
                if not target.resolve().is_relative_to(uploads.resolve()): raise ValueError('Upload target escaped recovery directory.')
                if member.isdir(): target.mkdir(parents=True, exist_ok=True)
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    expected = hashlib.sha256()
                    with archive.extractfile(member) as source, target.open('xb') as target_file:
                        while chunk := source.read(1024 * 1024):
                            expected.update(chunk); target_file.write(chunk)
                    if digest(target) != expected.hexdigest(): raise RuntimeError('Restored upload readback failed.')
                    verified_files += 1
        (destination / 'recovery.json').write_text(json.dumps({'schema_version': 1, 'container': container, 'network': 'none', 'database_readback': 'passed', 'upload_entries': len(names)}, indent=2) + '\n')
        return {'outcome': 'passed', 'operation': 'restore', 'database_readback': 'passed', 'upload_entries': len(names), 'upload_files_verified': verified_files, 'container': container}
    except Exception:
        if started: subprocess.run(['docker', 'rm', '-f', container], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='operation', required=True)
    create = commands.add_parser('backup'); create.add_argument('--root', type=Path, default=Path.cwd()); create.add_argument('--out', type=Path, required=True)
    check = commands.add_parser('check'); check.add_argument('bundle', type=Path)
    recover = commands.add_parser('restore'); recover.add_argument('bundle', type=Path); recover.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.operation == 'backup': result = backup(args.root, args.out)
        elif args.operation == 'restore': result = restore(args.bundle, args.out)
        else: validate(args.bundle); result = {'outcome': 'passed', 'operation': 'check'}
        print(json.dumps(result)); return 0
    except (OSError, ValueError, RuntimeError) as exc:
        print(json.dumps({'outcome': 'failed', 'error': str(exc)})); return 1


if __name__ == '__main__': raise SystemExit(main())
