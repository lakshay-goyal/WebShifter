"""BenchmarkCandidateWriter: every owner-reported miss becomes a draft benchmark case for a human to review.

Sources (in <seo_dir>):
    feedback.jsonl           decision rejected | reverted with reason false_positive  -> decoy: true
    feedback/missed.jsonl    {check, file, line, ts} from `seo-agents verdict --missed`  -> decoy: false

Each becomes tests/fixtures/benchmark/_candidates/<ts>-<id>/ with `snippet<ext>` (the 30 lines around the locator,
client identifiers replaced by placeholders) and a draft `defects.json`. Candidates are never gated and the real
fixtures are never touched; a human moves a reviewed candidate into a fixture.

    BenchmarkCandidateWriter(candidates_dir=None, clock=None).write(seo_dir, client_root) -> [created dirs]
"""

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from seo_agents.agent_evaluation.retro.retro_packet import ENGINE_DIR, read_jsonl

CANDIDATES_DIR = ENGINE_DIR / 'tests' / 'fixtures' / 'benchmark' / '_candidates'
SNIPPET_LINES = 30
URL = re.compile(r'https?://[^\s"\'<>)]+')
EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+')
DOMAIN = re.compile(r'\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|shop|store|in|uk|de|au|ca)\b', flags=re.I)
PHONE = re.compile(r'\+?\d[\d\s().-]{8,}\d')


def anonymise(text, client_names):
    text = URL.sub('https://example.com/path', text)
    text = EMAIL.sub('owner@example.com', text)
    text = DOMAIN.sub('example.com', text)
    text = PHONE.sub('+1 555 0100', text)
    for name in sorted({name for name in client_names if name and len(name) > 2}, key=len, reverse=True):
        text = re.sub(re.escape(name), 'ClientName', text, flags=re.I)
    return text


def client_names(client_root):
    name = Path(client_root).resolve().name
    return {name, name.replace('-', ' '), name.replace('_', ' '), name.replace('-', ''), name.replace('_', '')}


class BenchmarkCandidateWriter:
    def __init__(self, candidates_dir=None, clock=None):
        self.candidates_dir = Path(candidates_dir) if candidates_dir else CANDIDATES_DIR
        self.clock = clock or (lambda: datetime.now(timezone.utc))

    @staticmethod
    def misses(seo_dir):
        seo_dir = Path(seo_dir)
        rows = [{'check': event.get('check'), 'file': event.get('file'), 'line': event.get('line'), 'decoy': True,
                 'source': 'feedback:' + str(event.get('decision'))}
                for event in read_jsonl(seo_dir / 'feedback.jsonl')
                if event.get('decision') in ('rejected', 'reverted') and event.get('reason') == 'false_positive']
        rows += [{'check': row.get('check'), 'file': row.get('file'), 'line': row.get('line'), 'decoy': False,
                  'source': 'missed'} for row in read_jsonl(seo_dir / 'feedback' / 'missed.jsonl')]
        return [row for row in rows if row['check'] and row['file']]

    def write(self, seo_dir, client_root):
        ts = self.clock().strftime('%Y%m%dT%H%M%SZ')
        existing = {path.name.split('-', 1)[-1] for path in self.candidates_dir.iterdir()} if self.candidates_dir.is_dir() else set()
        names = client_names(client_root)
        created = []
        for miss in self.misses(seo_dir):
            key = f"{miss['check']}|{miss['file']}|{miss['line']}|{miss['decoy']}"
            case_id = hashlib.sha1(key.encode('utf-8')).hexdigest()[:10]
            if case_id in existing:
                continue
            existing.add(case_id)
            created.append(self.write_one(ts, case_id, miss, Path(client_root), names))
        return created

    def write_one(self, ts, case_id, miss, client_root, names):
        source = client_root / str(miss['file'])
        try:
            lines = source.read_text(encoding='utf-8', errors='replace').splitlines()
        except OSError:
            lines = []
        try:
            line = max(1, int(miss['line'] or 1))
        except (TypeError, ValueError):
            line = 1
        start = max(0, line - 1 - SNIPPET_LINES // 2)
        snippet = anonymise('\n'.join(lines[start:start + SNIPPET_LINES]), names)
        case_dir = self.candidates_dir / f'{ts}-{case_id}'
        case_dir.mkdir(parents=True, exist_ok=True)
        snippet_name = 'snippet' + (Path(str(miss['file'])).suffix or '.txt')
        (case_dir / snippet_name).write_text(snippet + '\n', encoding='utf-8')
        entry = {'id': f"candidate-{miss['check']}-{case_id}", 'check': miss['check'], 'file': snippet_name,
                 'line': line - start, 'decoy': miss['decoy'], 'split': 'dev', 'status': 'candidate',
                 'source': miss['source'], 'original_file': anonymise(str(miss['file']), names)}
        (case_dir / 'defects.json').write_text(json.dumps({'defects': [entry]}, indent=2) + '\n', encoding='utf-8')
        return case_dir
