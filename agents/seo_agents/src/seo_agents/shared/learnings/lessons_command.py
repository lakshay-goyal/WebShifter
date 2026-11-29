"""`seo-agents lessons list|expire <id>|restore <id> [--root PATH] [--json]`."""

from __future__ import annotations

import json
from pathlib import Path

from seo_agents.shared.errors.exceptions import InvalidInputError
from seo_agents.shared.errors.exit_codes import EXIT_OK
from seo_agents.shared.learnings.lesson_store import LessonStore


def run_lessons(args) -> int:
    root = Path(getattr(args, 'root', None) or '.').expanduser()
    store = LessonStore(root, seo_dir=getattr(args, 'out', None))
    if args.action == 'list':
        lessons = store.all()
        if getattr(args, 'json', False):
            print(json.dumps(lessons, indent=2, ensure_ascii=False))
            return EXIT_OK
        if not lessons:
            print('no lessons (' + str(store.global_path) + ', ' + str(store.client_path) + ')')
        for lesson in lessons:
            pattern = (lesson.get('pattern') or {}).get('file_glob') or ''
            print('\t'.join(str(v) for v in (lesson.get('id'), lesson.get('status') or 'active', lesson.get('scope'),
                                             lesson.get('kind'), lesson.get('check'), pattern,
                                             'hits=' + str(lesson.get('hits') or 0),
                                             'idle=' + str(lesson.get('runs_since_fired') or 0))))
        return EXIT_OK
    if not args.lesson_id:
        raise InvalidInputError('seo-agents lessons ' + args.action + ' needs a lesson id')
    lesson = store.set_status(args.lesson_id, 'expired' if args.action == 'expire' else 'active')
    if lesson is None:
        raise InvalidInputError('unknown lesson id: ' + args.lesson_id)
    if getattr(args, 'json', False):
        print(json.dumps(lesson, indent=2, ensure_ascii=False))
    else:
        print(args.lesson_id + ': ' + lesson['status'])
    return EXIT_OK
