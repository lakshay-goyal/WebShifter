#!/usr/bin/env python3
"""The owner's approvals for one client: <client folder>/approvals.json. Called by `agency`.

The owner approves by changing false to true in approvals.json. Nothing else: no key, no command.

    approvals.py sync <client_dir>               record gates set to true, reset gates whose work changed, print the table
    approvals.py status <client_dir>             print the table only
    approvals.py snapshot <client_dir> <dir>     before a Claude session: remember approvals.json and the approval records
    approvals.py guard <client_dir> <dir>        after it: undo any approval Claude gave itself

Build gates (concept, design, catalog values, research waivers, SEO waiver) are recorded by the client's harness
(`.agents/harness/cli.py approvals --sync`). One-time clients also get the marketing gates below, recorded in
agents/email_agent and agents/whatsapp_agent. Reads SLUG, TIER and APPROVER from the environment (set by `agency`).
"""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

AGENCY = Path(__file__).resolve().parents[2]
FILE = 'approvals.json'
# One-time clients approve the offline marketing packages here too. Gate -> (agent, kit gate, what it covers).
MARKETING = {
    'email_profile': ('email', 'profile', 'the email business profile (facts, voice, colours)'),
    'email_plan': ('email', 'plan', 'the email flow plan'),
    'email_release': ('email', 'release', 'the finished emails, ready to package'),
    'whatsapp_review': ('whatsapp', None, 'the WhatsApp assistant design'),
}
# Approval records the harness writes under context/evidence/ (a Claude session must never touch them).
RECORDS = ('context/evidence/concept-approval.json', 'context/evidence/quality/design-approval.json',
           'context/evidence/catalog-approval.json', 'context/evidence/seo/seo-waiver.json')
RECORD_GLOBS = ('context/evidence/research/waiver-*.json',)


def env(key, default=''):
    return os.environ.get(key, default).strip()


def load(client):
    path = Path(client) / FILE
    try:
        data = json.loads(path.read_text())
    except FileNotFoundError:
        return None
    except json.JSONDecodeError as exc:
        sys.exit(f'Error: {path} is not valid JSON ({exc}). Fix the typo (a missing comma or quote) and run the command again.')
    if not isinstance(data, dict):
        sys.exit(f'Error: {path} must be a JSON object.')
    return data


def save(client, data):
    path = Path(client) / FILE
    tmp = path.with_name('.' + FILE + '.tmp')
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    os.replace(tmp, path)


def harness(client, *args):
    """Run the client's harness approvals command; returns its JSON result."""
    cmd = [sys.executable, str(Path(client) / '.agents/harness/cli.py'), '--root', str(client), 'approvals', *args]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        sys.exit('Error: the harness could not read approvals.json:\n' + (proc.stderr or proc.stdout).strip())


def kit(agent, *args):
    """Run an email/WhatsApp kit command; returns (exit code, parsed JSON or None, raw output)."""
    cwd = AGENCY / 'agents' / (agent + '_agent')
    proc = subprocess.run(['node', 'kit/cli.mjs', *args], cwd=cwd, capture_output=True, text=True)
    try:
        out = json.loads(proc.stdout)
    except json.JSONDecodeError:
        out = None
    return proc.returncode, out, (proc.stdout + proc.stderr).strip()


def marketing(client, data, sync):
    """Email and WhatsApp gates for one-time clients: [(gate, state, what, note)]."""
    if env('TIER') != 'one-time':
        return []
    slug, by, rows = env('SLUG'), env('APPROVER', 'owner') or 'owner', []
    for gate, (agent, kit_gate, what) in MARKETING.items():
        seed, note = gate not in data, ''
        if not (AGENCY / 'agents' / (agent + '_agent') / 'outputs' / slug).is_dir():
            state = 'not ready'; note = 'the ' + agent + ' workspace does not exist yet'
        elif agent == 'email':
            code, out, raw = kit('email', 'manifest', 'status', '--store', slug, '--json')
            state = ((out or {}).get('gates') or {}).get(kit_gate, 'unknown')
        else:
            code, out, raw = kit('whatsapp', 'manifest', 'status', '--client', slug)
            state = {'current': 'approved', 'stale': 'superseded', 'unreviewed': 'pending'}.get((out or {}).get('review'), 'unknown')
        if seed:  # first time this gate appears: keep an approval already recorded in the email/WhatsApp kit
            data[gate] = state == 'approved'
        value = data[gate]
        if value is not True:
            if value is not False:
                rows.append((gate, 'invalid', what, 'use true or false'))
            elif state == 'approved':
                rows.append((gate, 'approved earlier', what, 'set it to true to keep it; the package was already approved'))
            else:
                rows.append((gate, 'not ready' if state == 'not ready' else 'waiting for you', what, note))
            continue
        if state == 'approved':
            rows.append((gate, 'approved', what, '')); continue
        if not sync:
            rows.append((gate, 'approved, not recorded yet', what, 'run ./agency approve to record it')); continue
        if state == 'superseded':
            data[gate] = False
            rows.append((gate, 'reset to false', what, 'the work changed after you approved it: review it again, then set it to true')); continue
        if state != 'pending':
            data[gate] = False
            rows.append((gate, 'reset to false', what, note or 'nothing to approve yet')); continue
        if agent == 'email':
            code, out, raw = kit('email', 'manifest', 'approve', '--store', slug, '--gate', kit_gate, '--by', by, '--json')
        else:
            code, out, raw = kit('whatsapp', 'review', '--client', slug, '--by', by)
        if code == 0:
            rows.append((gate, 'approved', what, 'recorded now'))
        else:
            data[gate] = False
            summary = ' '.join((out or {}).get('summary') or []) if isinstance(out, dict) else ''
            rows.append((gate, 'reset to false', what, (summary or raw or 'refused')[:300]))
    return rows


def table(client, build, extra):
    print(f'  {Path(client).name}/{FILE}')
    rows = [(r['gate'], r['state'], r.get('what', ''), r.get('note', '')) for r in build['gates']] + extra
    width = max([len(r[0]) for r in rows] + [10])
    for gate, state, what, note in rows:
        mark = {'approved': '✓', 'reset to false': '!', 'invalid': '!', 'changed since approval': '!'}.get(state, '·')
        print(f'  {mark} {gate.ljust(width)}  {state.ljust(26)} {what}')
        if note:
            print(f'    {"".ljust(width)}  {note}')


def run(client, sync):
    build = harness(client, *(['--sync', '--reviewer', env('APPROVER', 'owner') or 'owner'] if sync else []))
    data = load(client)
    extra = marketing(client, data, sync)
    save(client, data)
    table(client, build, extra)


def records(client):
    root = Path(client)
    found = {p for p in RECORDS if (root / p).is_file()}
    for pattern in RECORD_GLOBS:
        found |= {p.relative_to(root).as_posix() for p in root.glob(pattern)}
    return {p: hashlib.sha256((root / p).read_bytes()).hexdigest() for p in sorted(found)}


def leaves(data, prefix=()):
    for key, value in (data or {}).items():
        if isinstance(value, dict):
            yield from leaves(value, prefix + (key,))
        else:
            yield prefix + (key,), value


def snapshot(client, folder):
    folder = Path(folder); folder.mkdir(parents=True, exist_ok=True)
    (folder / 'state.json').write_text(json.dumps({'approvals': load(client), 'records': records(client)}))


def guard(client, folder):
    """Undo approvals a Claude session gave itself: false->true flips and edited or new approval records."""
    before = json.loads((Path(folder) / 'state.json').read_text())
    old = dict(leaves(before['approvals']))
    data = load(client)
    if data is None and before['approvals'] is not None:
        save(client, before['approvals']); data = before['approvals']
        print('  ! Claude deleted approvals.json during the session: restored it')
    undone = []
    for path, value in leaves(data):
        if value is True and old.get(path) is not True:
            node = data
            for key in path[:-1]: node = node[key]
            node[path[-1]] = False; undone.append('.'.join(path))
    now = records(client)
    for rel, sha in now.items():
        if before['records'].get(rel) == sha:
            continue
        path = Path(client) / rel
        try:
            gate = json.loads(path.read_text()).get('gate')
        except (OSError, json.JSONDecodeError):
            gate = None
        path.unlink()
        if isinstance(gate, list) and gate:
            node = data
            for key in gate[:-1]: node = node.setdefault(key, {})
            node[gate[-1]] = False
            undone.append('.'.join(gate) + ' (Claude wrote its record)')
    if undone:
        save(client, data)
        print('  ! Claude changed approvals during the session. Undone, so these need your approval again: ' + ', '.join(undone))


def main(argv):
    if len(argv) < 2 or argv[0] not in {'sync', 'status', 'snapshot', 'guard'}:
        sys.exit(__doc__)
    cmd, client = argv[0], Path(argv[1]).resolve()
    if cmd in {'sync', 'status'}:
        run(client, cmd == 'sync')
    elif cmd == 'snapshot':
        snapshot(client, argv[2])
    else:
        guard(client, argv[2])


if __name__ == '__main__':
    main(sys.argv[1:])
