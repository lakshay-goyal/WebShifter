#!/usr/bin/env python3
"""Export reviewed first-party Shopify source into a new isolated client directory."""
import argparse
import importlib.util
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


# Plugin tiers. A client gets exactly one tier's plugins. Tier-neutral engines (features/*-engine) and
# shared infrastructure ship to every client; a one-time client receives no premium plugin code
# (PREMIUM_ONLY) and a premium client receives no one-time plugin code (ONE_TIME_ONLY). Shared code
# reaches plugin code only through apps/admin/app/lib/optional-plugin-hooks.server.ts, and
# tests/plugin-dashboard/tier-boundaries.test.ts keeps both lists and the import graph consistent.
TIERS = ('one-time', 'premium')
TIER_FILE = 'apps/admin/app/features/plugin-dashboard/plugin-tier.ts'
PREMIUM_ONLY = (
    'apps/admin/app/features/email-agent-premium/',
    'apps/admin/app/features/whatsapp-agent-premium/',
    'apps/admin/app/features/pinterest-agent-premium/',
    'apps/admin/app/routes/app.email-agent-premium.tsx',
    'apps/admin/app/routes/api.email-agent-premium.event.tsx',
    'apps/admin/app/routes/api.email-agent-premium.snapshot.tsx',
    'apps/admin/app/routes/api.email-agent-premium.worker.tsx',
    'apps/admin/app/routes/app.whatsapp-premium.tsx',
    'apps/admin/app/routes/api.whatsapp-premium-feed.tsx',
    'apps/admin/app/routes/app.pinterest-agent-premium.tsx',
    'apps/admin/app/routes/api.pinterest-agent-premium.worker.tsx',
    'tests/email-agent-premium/',
    'tests/whatsapp-agent-premium/',
    'tests/pinterest-agent-premium/',
    'docs/email-agent-premium.md',
    'docs/whatsapp-agent-premium.md',
    'docs/evidence/email-agent-premium-2026-11-22/',
    'shopify-vault/01-Repository/Email Agent Premium Bridge.md',
    'shopify-vault/01-Repository/WhatsApp Agent Premium Integration.md',
)
ONE_TIME_ONLY = (
    'apps/admin/app/features/email-marketing/',
    'apps/admin/app/routes/app.email-editor.tsx',
    'apps/admin/app/routes/app.email-automation.tsx',
    'apps/admin/app/routes/api.email-automation.worker.tsx',
    'apps/admin/app/routes/api.email-automation.notify-me.tsx',
    'apps/admin/app/routes/api.email-automation.product-view.tsx',
    'scripts/email-automation-export.mjs',
    'tests/email-automation/',
    'tests/agent-packages/',
    'apps/admin/app/features/pinterest-agent/',
    'apps/admin/app/routes/app.pinterest-agent.tsx',
    'tests/pinterest-agent/',
    'apps/admin/app/features/whatsapp-support/',
    'apps/admin/app/routes/app.whatsapp.tsx',
    'tests/whatsapp-automation/',
    'tests/plugin-dashboard/workflow-layout.test.ts',
    'scripts/whatsapp-automation-export.mjs',
    'docs/email-automation.md',
    'docs/email-automation-verification.md',
    'docs/email-editor.md',
    'docs/email-runtime-profile.md',
    'docs/whatsapp-runtime-profile.md',
    'docs/evidence/email-editor-2026-11-22/',
    'docs/evidence/email-automation-desktop.png',
    'docs/evidence/email-automation-mobile.png',
    'shopify-vault/01-Repository/Email Automation Runtime.md',
)
SCHEDULER_FILE = 'scripts/agency-scheduler.mjs'
CRONTAB_FILE = 'scripts/scheduler/agency-scheduler.crontab.example'
# Lines naming the other tier's plugin code or docs are dropped from these overview documents.
TIER_LINK_DOCUMENTS = ('README.md', 'AGENTS.md', 'apps/admin/app/features/README.md')
PREMIUM_LINK_MARKERS = ('agent-premium',)
ONE_TIME_LINK_MARKERS = (
    'features/email-marketing/', '(email-marketing/', 'features/whatsapp-support/', '(whatsapp-support/',
    '(pinterest-agent/', 'email-runtime-profile.md', 'whatsapp-runtime-profile.md', 'email-editor.md',
    'docs/email-automation.md', 'email-automation-export.mjs', 'whatsapp-automation-export.mjs',
)
PREMIUM_PREVIEW = {
    'scripts/dashboard-preview/one-time-pages.tsx': (
        '/** One-time plugin pages for the local dashboard preview: none in a premium client. */\n'
        'export const oneTimePages = [] as const;\n'
    ),
    'scripts/dashboard-preview/one-time-seed.ts': (
        '/** One-time plugin drafts for the local dashboard preview: none in a premium client. */\n'
        'export async function seedOneTimePreviewData(_shop: string, _repository: string) {}\n'
    ),
}
ONE_TIME_PREVIEW = (
    '/** Premium plugin pages for the local dashboard preview: none in a one-time client. */\n'
    'export const premiumPages = [] as const;\n'
)


def _listed(rel, paths):
    return any(rel == p or (p.endswith('/') and rel.startswith(p)) for p in paths)


def tier_excluded(rel, tier):
    """True when this template file belongs only to the other tier's plugins."""
    return (tier == 'one-time' and _listed(rel, PREMIUM_ONLY)) or (tier == 'premium' and _listed(rel, ONE_TIME_ONLY))


def tier_rewrites(tier):
    """Exported files whose client copy differs by tier: {path: function(text) -> text}."""
    def tier_literal(text):
        old = 'export const clientPluginTier = "all" as'
        if old not in text: raise ValueError('Plugin tier marker missing in ' + TIER_FILE)
        return text.replace(old, 'export const clientPluginTier = "%s" as' % tier)
    def scheduler_literal(text):
        old = 'export const CLIENT_PLUGIN_TIER = "all";'
        if old not in text: raise ValueError('Plugin tier marker missing in ' + SCHEDULER_FILE)
        return text.replace(old, 'export const CLIENT_PLUGIN_TIER = "%s";' % tier)
    def drop_lines_naming(markers):
        return lambda text: ''.join(line for line in text.splitlines(True) if not any(m in line for m in markers))
    drop_links = drop_lines_naming(PREMIUM_LINK_MARKERS if tier == 'one-time' else ONE_TIME_LINK_MARKERS)
    rewrites = {TIER_FILE: tier_literal, SCHEDULER_FILE: scheduler_literal}
    rewrites.update({path: drop_links for path in TIER_LINK_DOCUMENTS})
    if tier == 'one-time':
        def env_without_premium(text):
            start = text.find('# Optional WhatsApp Agent Premium')
            end_marker = '# referenced by each mapping in the deployment secret store.\n'
            end = text.find(end_marker, start)
            if start < 0 or end < 0: raise ValueError('Premium block markers missing in apps/admin/.env.example')
            return text[:start] + text[end + len(end_marker):]
        rewrites.update({
            'scripts/dashboard-preview/premium-pages.tsx': lambda text: ONE_TIME_PREVIEW,
            'apps/admin/.env.example': env_without_premium,
        })
    else:
        def premium_crontab(text):
            # Premium clients have no native email worker: run marketing-history maintenance instead.
            email, derive = '$RUN email"', '$RUN derive"'
            if email not in text or derive not in text: raise ValueError('Scheduler job lines missing in ' + CRONTAB_FILE)
            lines = [line for line in text.splitlines(True) if derive not in line]
            return ''.join(line.replace('agency-email.lock    ', 'agency-marketing.lock').replace('$RUN email"    ', '$RUN marketing"')
                           if email in line else line for line in lines)
        rewrites.update({path: (lambda text, body=body: body) for path, body in PREMIUM_PREVIEW.items()})
        rewrites[CRONTAB_FILE] = premium_crontab
    return rewrites


def policy_module():
    spec = importlib.util.spec_from_file_location('harness_scaffold_export_policy', Path(__file__).with_name('export_policy.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); return module


def destination_path(out):
    requested = Path(out).absolute()
    # macOS system aliases are ordinary OS paths, not client-controlled aliases.
    system_aliases = {Path('/tmp'), Path('/var'), Path('/etc')} if sys.platform == 'darwin' else set()
    for path in [requested, *requested.parents]:
        if path.is_symlink() and path not in system_aliases:
            raise ValueError('Destination cannot traverse a symlink: ' + str(path))
    return requested.resolve()


def git_init_commit(path, client):
    try:
        subprocess.run(['git', 'init'], cwd=str(path), check=True, capture_output=True, text=True)
        subprocess.run(['git', 'add', '-A'], cwd=str(path), check=True, capture_output=True, text=True)
        subprocess.run(
            ['git', '-c', 'user.name=agency', '-c', 'user.email=agency@localhost',
             'commit', '-m', f'Initial client scaffold: {client}'],
            cwd=str(path), check=True, capture_output=True, text=True)
    except (OSError, subprocess.CalledProcessError) as exc:
        raise ValueError('Client exported but git init/commit failed: ' + str(exc))


def scaffold(source, out, client, tier=None):
    source = Path(source).resolve(); out = destination_path(out)
    if out.exists(): raise ValueError('Destination exists; refusing to overwrite client work')
    if out.is_relative_to(source): raise ValueError('Destination must be outside the template')
    policy = policy_module(); plan = policy.export_plan(source, 'shopify')
    if plan['blocked']:
        raise ValueError('Export blocked by candidate credentials: ' + ', '.join(item['path'] for item in plan['blocked']))
    if '.agents/harness/cli.py' not in plan['files']: raise ValueError('Source is missing the client harness')
    if tier is not None and tier not in TIERS: raise ValueError('Tier must be one of: ' + ', '.join(TIERS))
    pruned = sorted(rel for rel in plan['files'] if tier and tier_excluded(rel, tier))
    for rel in pruned: del plan['files'][rel]
    rewrites = tier_rewrites(tier) if tier else {}
    missing = [rel for rel in rewrites if rel not in plan['files']]
    if missing: raise ValueError('Tier rewrite targets missing from the template: ' + ', '.join(missing))
    out.parent.mkdir(parents=True, exist_ok=True)
    temp = Path(tempfile.mkdtemp(prefix='.client-scaffold-', dir=out.parent))
    try:
        for rel, expected in plan['files'].items():
            src = source/rel; dest = temp/rel
            if src.is_symlink() or any(p.is_symlink() for p in src.parents if p.is_relative_to(source)):
                raise ValueError('Source changed to a symlink during export: ' + rel)
            if hashlib.sha256(src.read_bytes()).hexdigest() != expected:
                raise ValueError('Source changed during export; create a new plan: ' + rel)
            dest.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(src, dest)
            if hashlib.sha256(dest.read_bytes()).hexdigest() != expected:
                raise ValueError('Source changed while copying: ' + rel)
            if rel in rewrites:
                dest.write_text(rewrites[rel](dest.read_text(encoding='utf-8')), encoding='utf-8')
                plan['files'][rel] = hashlib.sha256(dest.read_bytes()).hexdigest()
        blocked = policy.check_tree(temp)
        if blocked: raise ValueError('Export validation failed: ' + ', '.join(item['path'] for item in blocked))
        cli = temp/'.agents/harness/cli.py'
        subprocess.run([sys.executable, str(cli), '--root', str(temp), 'init', '--client', client, '--platform', 'shopify'], check=True, capture_output=True, text=True)
        project = temp/'context/project.json'; obj = json.loads(project.read_text())
        commit = subprocess.run(['git', '-C', str(source), 'rev-parse', 'HEAD'], capture_output=True, text=True)
        dirty = subprocess.run(['git', '-C', str(source), 'status', '--porcelain'], capture_output=True, text=True)
        manifest = policy.public_manifest(plan)
        obj['template'] = {'commit': commit.stdout.strip() if commit.returncode == 0 else None, 'dirty': bool(dirty.stdout.strip()), 'export_manifest': 'context/template-export.json', 'export_sha256': manifest['manifest_sha256'], 'selection': 'Reviewed first-party workspace graph; activate only scoped services.', 'plugin_tier': tier or 'all', 'tier_pruned_files': len(pruned)}
        project.write_text(json.dumps(obj, indent=2) + '\n')
        (temp/'context/template-export.json').write_text(json.dumps(manifest, indent=2, sort_keys=True) + '\n')
        subprocess.run([sys.executable, str(cli), '--root', str(temp), 'scan'], check=True, capture_output=True, text=True)
        if out.exists() or out.is_symlink(): raise ValueError('Destination appeared during export; refusing to overwrite')
        temp.rename(out)
        git_init_commit(out, client)
    except BaseException:
        shutil.rmtree(temp, ignore_errors=True); raise
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--out', type=Path)
    parser.add_argument('--client')
    parser.add_argument('--plan', action='store_true', help='Print exact inclusion hashes/exclusions; no copy')
    parser.add_argument('--tier', choices=TIERS, help='Plugin tier: one-time or premium plugins only, never both (default: every plugin)')
    args = parser.parse_args()
    try:
        if args.plan:
            plan = policy_module().export_plan(args.source, 'shopify'); print(json.dumps(plan, indent=2)); return int(bool(plan['blocked']))
        if not args.out or not args.client: parser.error('--out and --client are required unless --plan is used')
        print(scaffold(args.source, args.out, args.client, args.tier)); return 0
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        parser.exit(1, str(exc) + '\n')

if __name__ == '__main__': raise SystemExit(main())
