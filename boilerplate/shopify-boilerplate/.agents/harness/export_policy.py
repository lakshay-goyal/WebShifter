#!/usr/bin/env python3
"""Reviewed first-party export policy. Reports paths and reasons, never secret values."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re

POLICY_VERSION = 1
DIRECTORIES = {
    'shopify': ('apps', 'packages', 'scripts', 'tests', 'config', 'infrastructure', 'public', 'assets', 'docs', 'examples', 'contracts', '.agents/harness', '.agents/skills', '.github', 'shopify-vault'),
    'wordpress': ('apps', 'packages', 'modules', 'bin', 'scripts', 'tests', 'config', 'infrastructure', 'public', 'assets', 'docs', 'contracts', '.agents/harness', '.agents/skills', '.github', 'wordpress/themes', 'wordpress/site/config'),
}
ROOT_FILES = {'package.json', '.mcp.json', 'bun.lock', 'bun.lockb', 'AGENTS.md', 'README.md', 'CLAUDE.md', 'LICENSE', 'LICENSE.md', 'setups.md', '.gitignore', '.gitattributes', '.nvmrc', '.node-version', '.env.example', '.dockerignore', 'Dockerfile', 'compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml', 'turbo.json', 'bunfig.toml', 'tsconfig.json', 'agency.config.json', 'wordpress/site/composer.json', 'wordpress/site/composer.lock', 'wordpress/site/.env.example', 'wordpress/site/wp-cli.yml'}
EXCLUDED_DIRS = {'.git', 'node_modules', 'vendor', 'context', '.turbo', '.shopify', '.expo', '.next', 'build', 'dist', 'coverage', '__pycache__', 'uploads', 'artifacts', 'test-results', 'playwright-report', 'backups', 'backup', '.backups', '.backup', 'secrets', '.secrets', '.aws', '.ssh', '.gnupg', '.cache'}
PRIVATE_NAMES = {'.npmrc', '.pypirc', '.netrc', '.envrc', '.git-credentials', '.ds_store', 'credentials.json', 'credential.json', 'auth.json', 'service-account.json', 'service_account.json', 'secrets.json', 'secret.json', 'id_rsa', 'id_ed25519'}
PRIVATE_SUFFIXES = ('.sqlite', '.sqlite3', '.sqlite-journal', '.db', '.sql', '.dump', '.pem', '.key', '.p12', '.pfx', '.keystore', '.log', '.tsbuildinfo', '.pyc', '.bak', '.old', '.orig', '.save', '.swp', '.swo', '.zip', '.tar', '.gz', '.tgz', '.7z', '.rar', '~')
# Deliberately narrow signatures supplement path policy. This is not a universal secret detector.
# Reviewed schema migrations are source, not database dumps: without them a client database
# gets no tables. Only the exact Prisma layout qualifies; every other .sql stays excluded.
SCHEMA_MIGRATION = re.compile(r'(?:^|/)prisma/migrations/[0-9]{14}_[a-z0-9_]+/migration\.sql$')
SIGNATURES = [
    ('private key material', re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----')),
    ('Shopify private token', re.compile(rb'\bshp(?:at|ca|pa|ss)_[a-fA-F0-9]{32}\b')),
    ('GitHub private token', re.compile(rb'\bgh[pousr]_[A-Za-z0-9]{36,255}\b')),
    ('AWS access key', re.compile(rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b')),
    ('credential JSON private key', re.compile(rb'"private_key"\s*:\s*"[^"\r\n]{24,}')),
]

def exclusion_reason(relative):
    """Shared filter for source fingerprints and copies; never follows aliases."""
    rel = PurePosixPath(str(relative).replace('\\', '/'))
    if rel.is_absolute() or '..' in rel.parts: return 'path outside export root'
    parts = [p.lower() for p in rel.parts]
    if any(p in EXCLUDED_DIRS and not (index == 1 and parts[0] == 'modules' and p in {'backup', 'backups'}) for index, p in enumerate(parts)): return 'private or generated directory'
    name = parts[-1] if parts else ''
    if name in PRIVATE_NAMES: return 'credential or machine-local filename'
    if name.startswith('.env') and name != '.env.example': return 'environment file or backup'
    if SCHEMA_MIGRATION.search(rel.as_posix()): return None
    if name.endswith(PRIVATE_SUFFIXES) or any(p.endswith(('.bak', '.old', '.backup', '~')) or any(marker in p for marker in ('.bak.', '.old.', '.backup.', '.orig.')) for p in parts): return 'backup, secret or generated suffix'
    if re.search(r'(?:^|[-_.])(?:credentials?|secrets?|service[-_]account)(?:[-_.]|$)', name) and name.endswith(('.json', '.yaml', '.yml', '.toml', '.txt')): return 'credential-bearing data filename'
    return None

def included(relative, platform):
    rel = str(relative).replace('\\', '/')
    return rel in ROOT_FILES or any(rel == base or rel.startswith(base + '/') for base in DIRECTORIES[platform])

def inspect_file(path):
    data = Path(path).read_bytes()
    return [name for name, regex in SIGNATURES if regex.search(data)]

def walk(root):
    """List aliases as entries but never traverse them; all output is relative."""
    root = Path(root).resolve()
    for current, dirs, files in os.walk(root, followlinks=False):
        dirs.sort(); files.sort()
        for name in list(dirs):
            path = Path(current)/name; rel = path.relative_to(root).as_posix()
            if path.is_symlink() or exclusion_reason(rel):
                dirs.remove(name); yield path, rel
        for name in files:
            path = Path(current)/name
            yield path, path.relative_to(root).as_posix()

def export_plan(root, platform):
    root = Path(root).resolve()
    if platform not in DIRECTORIES: raise ValueError('Unknown platform')
    files = {}; excluded = []; blocked = []
    for path, rel in walk(root):
        reason = 'symlink alias' if path.is_symlink() else exclusion_reason(rel)
        if reason is None and not included(rel, platform): reason = 'outside reviewed first-party export roots'
        if reason:
            excluded.append({'path': rel, 'reason': reason}); continue
        if not path.is_file(): continue
        reasons = inspect_file(path)
        if reasons: blocked.append({'path': rel, 'reasons': reasons}); continue
        files[rel] = hashlib.sha256(path.read_bytes()).hexdigest()
    body = {'policy_version': POLICY_VERSION, 'platform': platform, 'roots': list(DIRECTORIES[platform]), 'files': dict(sorted(files.items())), 'excluded': excluded, 'blocked': blocked}
    body['manifest_sha256'] = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()
    return body

def public_manifest(plan):
    # Client provenance must not carry filenames from excluded private inputs.
    counts = {}
    for item in plan.get('excluded', []): counts[item['reason']] = counts.get(item['reason'], 0) + 1
    result = {key: plan[key] for key in ('policy_version', 'platform', 'roots', 'files')}
    result['exclusion_counts'] = counts
    result['manifest_sha256'] = hashlib.sha256(json.dumps(result, sort_keys=True).encode()).hexdigest()
    return result

def check_tree(root):
    blocked = []
    for path, rel in walk(root):
        reason = 'symlink alias' if path.is_symlink() else exclusion_reason(rel)
        reasons = [reason] if reason else inspect_file(path) if path.is_file() else []
        if reasons: blocked.append({'path': rel, 'reasons': reasons})
    return blocked

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--check-tree', type=Path)
    group.add_argument('--plan', type=Path)
    parser.add_argument('--platform', choices=sorted(DIRECTORIES), default='shopify')
    args = parser.parse_args()
    try:
        result = {'blocked': check_tree(args.check_tree)} if args.check_tree else export_plan(args.plan, args.platform)
        print(json.dumps(result, indent=2)); return int(bool(result['blocked']))
    except (OSError, ValueError) as exc:
        print(json.dumps({'outcome': 'failed', 'error': str(exc)})); return 1

if __name__ == '__main__': raise SystemExit(main())
