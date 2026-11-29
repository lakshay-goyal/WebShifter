"""`seo-agents verdict`: the owner's decision on a change, the engine's fix results, and missed defects.

    verdict <id> accept|reject [--reason TEXT]       one `owner` event in feedback.jsonl (unknown id: exit 2)
    verdict --from-fix-run latest|FILE               one `engine` applied / failed / skipped event per ledger change
    verdict --missed --check C --file F [--line N]   one record in feedback/missed.jsonl (the retro's benchmark input)

A rejection also runs the three-rejections rule (FeedbackStore.learn): a client suppress lesson in learnings.md.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from seo_agents.agent_evaluation.feedback.feedback_store import (FeedbackStore, _read_json, known_changes,
                                                                 normalized_sha256, utc_now)
from seo_agents.shared.errors.exceptions import InvalidInputError
from seo_agents.shared.errors.exit_codes import EXIT_OK
from seo_agents.shared.workflow_support.output_layout import output_root_for

LEDGER_DECISIONS = {'applied': 'applied', 'skipped': 'skipped', 'conflict': 'failed', 'rolled_back': 'failed',
                    'failed': 'failed', 'error': 'failed', 'stale': 'failed', 'invalid': 'failed'}


def seo_dir_of(args) -> tuple[Path, Path]:
    root = Path(getattr(args, 'root', None) or '.').expanduser().resolve()
    return root, output_root_for(root, getattr(args, 'out', None))


def print_events(events: list[dict[str, Any]], as_json: bool) -> None:
    if as_json:
        print(json.dumps(events, indent=2, ensure_ascii=False))
        return
    for event in events:
        print(' '.join(str(event.get(k) or '-') for k in ('change_id', 'decision', 'source', 'check', 'file')))


def record_missed(args, seo_dir: Path) -> int:
    if not args.check or not args.file:
        raise InvalidInputError('seo-agents verdict --missed needs --check and --file')
    record = {'ts': utc_now(), 'check': args.check, 'file': args.file, 'line': args.line, 'reason': args.reason,
              'source': 'owner'}
    path = seo_dir / 'feedback' / 'missed.jsonl'
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('a', encoding='utf-8') as handle:
        handle.write(json.dumps(record, ensure_ascii=False) + '\n')
    print_events([{**record, 'change_id': 'missed', 'decision': 'missed'}], args.json)
    return EXIT_OK


def read_ledger(spec: str, seo_dir: Path) -> dict[str, Any]:
    path = seo_dir / 'fix-ledger.json' if spec == 'latest' else Path(spec).expanduser()
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError as error:
        raise InvalidInputError('no fix run found: ' + str(path)) from error
    except (OSError, json.JSONDecodeError) as error:
        raise InvalidInputError('fix ledger unreadable: ' + str(path)) from error
    runs = data.get('runs') if isinstance(data, dict) else None
    if isinstance(runs, list) and runs:                 # a ledger that keeps several runs: the newest one
        data = max((r for r in runs if isinstance(r, dict)), key=lambda r: str(r.get('run_id') or ''))
    if not isinstance(data, dict) or not isinstance(data.get('changes'), dict):
        raise InvalidInputError('not a fix ledger (no changes{}): ' + str(path))
    if data.get('dry_run'):
        raise InvalidInputError('the fix run was a dry run; nothing was applied: ' + str(path))
    return data


def record_fix_run(args, root: Path, seo_dir: Path) -> int:
    ledger = read_ledger(args.from_fix_run, seo_dir)
    store = FeedbackStore(seo_dir)
    run_id = ledger.get('run_id')
    seen = {(e.get('change_id'), e.get('run_id'), e.get('decision')) for e in store.events()}
    changes = known_changes(seo_dir, root)
    appended = []
    for change_id, entry in ledger['changes'].items():
        decision = LEDGER_DECISIONS.get(str((entry or {}).get('status')))
        if decision is None or (change_id, run_id, decision) in seen:
            continue
        info = changes.get(change_id) or {}
        new = info.get('new_snippet')
        event = {'run_id': run_id, 'change_id': change_id, 'check': info.get('check'),
                 'requirement': info.get('requirement'), 'file': info.get('file') or entry.get('file'),
                 'line': info.get('line'), 'branch': ledger.get('branch'), 'decision': decision, 'source': 'engine',
                 'reason': entry.get('reason') or entry.get('error'), 'op': entry.get('op'),
                 'applied_sha256': normalized_sha256(new) if decision == 'applied' else None,
                 'current_sha256': None}
        if decision == 'applied':
            event.update({'old_snippet': info.get('old_snippet'), 'new_snippet': new})
        appended.append(store.append(event))
    print_events(appended, args.json)
    return EXIT_OK


def record_decision(args, root: Path, seo_dir: Path) -> int:
    if not args.change_id or not args.decision:
        raise InvalidInputError('usage: seo-agents verdict <change-id> accept|reject [--reason TEXT]')
    store = FeedbackStore(seo_dir)
    info = known_changes(seo_dir, root).get(args.change_id)
    previous = store.latest_by_change().get(args.change_id)
    if info is None and previous is None:
        raise InvalidInputError('unknown change id: ' + args.change_id + ' (not in report.json, changes.json, '
                                'fix-ledger.json or feedback.jsonl under ' + str(seo_dir) + ')')
    info, previous = info or {}, previous or {}
    ledger = _read_json(seo_dir / 'fix-ledger.json') or {}
    in_ledger = isinstance(ledger, dict) and args.change_id in (ledger.get('changes') or {})
    event = {'run_id': ledger.get('run_id') if in_ledger else previous.get('run_id'),
             'change_id': args.change_id, 'check': info.get('check') or previous.get('check'),
             'requirement': info.get('requirement') or previous.get('requirement'),
             'file': info.get('file') or previous.get('file'), 'line': info.get('line') or previous.get('line'),
             'branch': ledger.get('branch') if in_ledger else previous.get('branch'),
             'decision': 'accepted' if args.decision == 'accept' else 'rejected', 'source': 'owner',
             'reason': args.reason, 'applied_sha256': previous.get('applied_sha256'), 'current_sha256': None}
    appended = [store.append(event)]
    if event['decision'] == 'rejected':
        for lesson in store.learn(root):
            print('seo-agents verdict: new client lesson ' + lesson['id'] + ' suppresses ' + str(lesson['check'])
                  + ' on ' + lesson['pattern']['file_glob'] + ' (context/seo/learnings.md)', file=sys.stderr)
    print_events(appended, args.json)
    return EXIT_OK


def run_verdict(args) -> int:
    root, seo_dir = seo_dir_of(args)
    if getattr(args, 'missed', False):
        return record_missed(args, seo_dir)
    if getattr(args, 'from_fix_run', None):
        return record_fix_run(args, root, seo_dir)
    return record_decision(args, root, seo_dir)
