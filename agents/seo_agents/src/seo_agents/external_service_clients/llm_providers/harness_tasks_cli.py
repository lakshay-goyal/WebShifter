"""`seo-agents tasks list|check|prune <path>`: help the host agent answer harness tasks.

    list  <path> [--json]          the pending tasks of tasks/index.json, grouped by agent
    check <path> [--json]          every pending answer against its task's output_schema (jsonschema); exit 1 on any
                                   missing or invalid answer, so structural errors are fixed before the rerun
    prune <path> [--keep-runs N]   remove answers / tasks / prompts no run referenced in the last N runs
          [--dry-run]

<path> is a client folder (its context/seo is used) or the context/seo folder itself.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from seo_agents.external_service_clients.llm_providers.harness_task_protocol import HarnessTaskStore

DEFAULT_KEEP_RUNS = 5


def output_root(path):
    path = Path(path)
    if (path / 'tasks').is_dir() or (path / 'answers').is_dir() or path.name == 'seo':
        return path
    return path / 'context' / 'seo'


def read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def pending_ids(store):
    """Ids from tasks/index.json in answering order; every task file when there is no index."""
    index = read_json(store.tasks_dir / 'index.json')
    if isinstance(index, dict):
        return [id for group in index.get('agents') or [] for id in group.get('ids') or []]
    if not store.tasks_dir.is_dir():
        return []
    return sorted(p.stem for p in store.tasks_dir.glob('*.json') if p.name != 'index.json')


def answer_errors(task, answer_file):
    """[] when answer_file is a valid answer for task, else readable errors."""
    if not answer_file.exists():
        return ['missing: no ' + answer_file.name]
    data = read_json(answer_file)
    if not isinstance(data, dict) or 'answer' not in data:
        return ['answer file must be a JSON object {"id": ..., "answer": ...}']
    errors = []
    if data.get('id') not in (None, task.get('id')):
        errors.append('id ' + repr(data.get('id')) + ' does not match the task id')
    answer, schema = data['answer'], task.get('output_schema')
    if not schema:
        return errors if answer is not None else errors + ['answer is null']
    if isinstance(answer, str):
        try:
            answer = json.loads(answer)
        except ValueError:
            return errors + ['answer must be a JSON object matching output_schema (got text that is not JSON)']
    import jsonschema
    validator_cls = jsonschema.validators.validator_for(schema, default=jsonschema.Draft202012Validator)
    try:
        validator_cls.check_schema(schema)
    except jsonschema.SchemaError as error:
        return errors + ['task output_schema is invalid: ' + error.message]
    for error in sorted(validator_cls(schema).iter_errors(answer), key=lambda e: list(e.absolute_path)):
        where = '/'.join(str(part) for part in error.absolute_path) or '(root)'
        errors.append(where + ': ' + error.message)
    return errors


def check(store, as_json=False):
    report = []
    for id in pending_ids(store):
        task = store.read_task(id)
        if task is None:
            report.append({'id': id, 'agent': None, 'errors': ['task file missing: tasks/' + id + '.json']})
            continue
        report.append({'id': id, 'agent': task.get('agent'), 'errors': answer_errors(task, store.answer_path(id))})
    bad = [row for row in report if row['errors']]
    if as_json:
        print(json.dumps({'tasks': len(report), 'invalid': len(bad), 'results': report}, indent=1))
    else:
        for row in bad:
            print(row['id'] + ' (' + str(row['agent']) + '):')
            for error in row['errors']:
                print('  - ' + error)
        print(str(len(report) - len(bad)) + '/' + str(len(report)) + ' answers valid')
    return 1 if bad else 0


def list_tasks(store, as_json=False):
    index = read_json(store.tasks_dir / 'index.json')
    if not isinstance(index, dict):
        print('no tasks/index.json under ' + str(store.root))
        return 0
    if as_json:
        print(json.dumps(index, indent=1))
        return 0
    print(str(index.get('pending_tasks', 0)) + ' pending task(s), run ' + str(index.get('run_id')))
    for group in index.get('agents') or []:
        print(group.get('agent') + ': ' + str(len(group.get('ids') or [])))
        for id in group.get('ids') or []:
            task = store.read_task(id) or {}
            answered = ' [answered]' if store.answer_path(id).exists() else ''
            print('  ' + id + '  attempt ' + str(task.get('attempt', '?')) + '  ' + str(task.get('prompt_path') or '')
                  + answered)
    return 0


def prune(store, keep_runs=DEFAULT_KEEP_RUNS, dry_run=False):
    runs = sorted(store.runs_dir.glob('*.json')) if store.runs_dir.is_dir() else []
    if not runs:
        print('no run records under ' + str(store.runs_dir) + ': nothing pruned')
        return 0
    kept_runs, old_runs = runs[-max(1, keep_runs):], runs[:-max(1, keep_runs)]
    keep = set(pending_ids(store))
    for record in kept_runs:
        keep.update((read_json(record) or {}).get('ids') or [])
    doomed = [p for p in sorted(store.answers_dir.glob('*.json')) if p.stem not in keep] if store.answers_dir.is_dir() else []
    doomed += [p for p in sorted(store.tasks_dir.glob('*.json')) if p.name != 'index.json' and p.stem not in keep]
    remaining_prompts = set()
    for path in store.tasks_dir.glob('*.json'):
        if path.name != 'index.json' and path.stem in keep:
            remaining_prompts.add(Path(str((read_json(path) or {}).get('system_ref') or '')).name)
    if store.prompts_dir.is_dir():
        doomed += [p for p in sorted(store.prompts_dir.glob('*.md')) if p.name not in remaining_prompts]
    doomed += old_runs
    for path in doomed:
        if dry_run:
            print('would remove ' + str(path.relative_to(store.root)))
        else:
            path.unlink(missing_ok=True)
    print(('would remove ' if dry_run else 'removed ') + str(len(doomed)) + ' file(s); kept ' + str(len(keep))
          + ' id(s) from the last ' + str(len(kept_runs)) + ' run(s)')
    return 0


def parse_args(argv):
    parser = argparse.ArgumentParser(prog='seo-agents tasks', description='Answer and maintain harness task files.')
    commands = parser.add_subparsers(dest='command', required=True)
    for name, text in (('list', 'print the pending tasks'), ('check', 'validate answers against output_schema'),
                       ('prune', 'remove answers no recent run referenced')):
        command = commands.add_parser(name, help=text)
        command.add_argument('path', help='client folder or its context/seo folder')
        if name in {'list', 'check'}:
            command.add_argument('--json', action='store_true', help='machine-readable output')
        if name == 'prune':
            command.add_argument('--keep-runs', type=int, default=DEFAULT_KEEP_RUNS, metavar='N')
            command.add_argument('--dry-run', action='store_true')
    return parser.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    store = HarnessTaskStore(output_root(args.path))
    if args.command == 'list':
        return list_tasks(store, args.json)
    if args.command == 'check':
        return check(store, args.json)
    return prune(store, args.keep_runs, args.dry_run)


if __name__ == '__main__':
    raise SystemExit(main())
