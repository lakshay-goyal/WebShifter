"""E6: feedback.jsonl, inference of accepted / reverted / edited on a temp git repo, `seo-agents verdict`."""

import json
import subprocess

import pytest

from seo_agents import main as cli
from seo_agents.agent_evaluation.feedback.feedback_store import (FeedbackStore, normalized_sha256,
                                                                 reconcile_before_run)

OLD = '<title>Shop</title>'
NEW = '<title>Oak Tables | Shop</title>'


def git(repo, *args):
    return subprocess.run(['git', *args], cwd=repo, check=True, capture_output=True, text=True).stdout


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    monkeypatch.delenv('SEO_OUTPUT_DIR', raising=False)
    monkeypatch.setenv('SEO_LESSONS_GLOBAL_PATH', str(tmp_path / 'global-lessons.jsonl'))


@pytest.fixture
def repo(tmp_path):
    root = tmp_path / 'client'
    (root / 'app' / 'routes').mkdir(parents=True)
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'config', 'user.email', 't@example.com')
    git(root, 'config', 'user.name', 't')
    for name in ('a', 'b', 'c'):
        (root / 'app' / 'routes' / (name + '.tsx')).write_text('line 1\n' + OLD + '\nline 3\n')
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'base')
    return root


def seo_dir(root):
    path = root / 'context' / 'seo'
    path.mkdir(parents=True, exist_ok=True)
    return path


def change(cid, file, check='title_tag'):
    return {'id': cid, 'check': check, 'requirement': 'content', 'op': 'replace_snippet', 'applier': 'code',
            'status': 'approved', 'code': {'file': file, 'line': 2, 'old_snippet': OLD, 'new_snippet': NEW}}


def apply_fix(root, changes):
    """What seo-fix leaves behind: a branch with the snippets applied, a ledger and the report."""
    out = seo_dir(root)
    (out / 'report.json').write_text(json.dumps({'changes': changes}))
    git(root, 'checkout', '-qb', 'seo/enhancement-1')
    for c in changes:
        path = root / c['code']['file']
        path.write_text(path.read_text().replace(OLD, NEW))
    git(root, 'commit', '-qam', 'seo fix')
    ledger = {'run_id': '20261129-1412', 'branch': 'seo/enhancement-1', 'report': 'context/seo/report.json',
              'dry_run': False, 'changes': {c['id']: {'op': 'replace_snippet', 'status': 'applied',
                                                       'file': c['code']['file']} for c in changes}}
    (out / 'fix-ledger.json').write_text(json.dumps(ledger))
    return out


def test_append_validates_and_fills_ts(tmp_path):
    store = FeedbackStore(tmp_path)
    event = store.append({'change_id': 'chg_000000000001', 'decision': 'applied', 'source': 'engine'})
    assert event['ts'].endswith('Z') and store.path.name == 'feedback.jsonl'
    with pytest.raises(ValueError):
        store.append({'change_id': 'chg_000000000001', 'decision': 'maybe', 'source': 'engine'})
    with pytest.raises(ValueError):
        store.append({'change_id': 'chg_000000000001', 'decision': 'accepted', 'source': 'robot'})
    assert len(store.events()) == 1


def test_reconcile_accepted_after_merge_reverted_and_edited(repo, capsys):
    ids = ['chg_aaaaaaaaaaa1', 'chg_bbbbbbbbbbb2', 'chg_ccccccccccc3']
    changes = [change(ids[0], 'app/routes/a.tsx'), change(ids[1], 'app/routes/b.tsx'),
               change(ids[2], 'app/routes/c.tsx')]
    out = apply_fix(repo, changes)
    assert cli.main(['verdict', '--from-fix-run', 'latest', '--root', str(repo), '--json']) == 0
    store = FeedbackStore(out)
    applied = store.events()
    assert [e['decision'] for e in applied] == ['applied'] * 3
    assert applied[0]['applied_sha256'] == normalized_sha256(NEW) and applied[0]['check'] == 'title_tag'
    # a second import of the same run appends nothing
    assert cli.main(['verdict', '--from-fix-run', 'latest', '--root', str(repo)]) == 0
    assert len(store.events()) == 3

    # still on the unmerged fix branch: pending
    assert store.reconcile(repo) == []

    # (a) leave it and merge; (b) restore old; (c) edit it
    git(repo, 'checkout', '-q', 'main')
    git(repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'seo/enhancement-1')
    (repo / 'app/routes/b.tsx').write_text('line 1\n' + OLD + '\nline 3\n')
    (repo / 'app/routes/c.tsx').write_text('line 1\n<title>Something the owner wrote</title>\nline 3\n')
    decisions = {e['change_id']: e for e in store.reconcile(repo)}
    assert decisions[ids[0]]['decision'] == 'accepted'
    assert decisions[ids[1]]['decision'] == 'reverted'
    assert decisions[ids[2]]['decision'] == 'edited' and decisions[ids[2]]['current_sha256']
    assert 'Something the owner wrote' in (out / 'feedback' / (ids[2] + '.diff')).read_text()
    assert store.reconcile(repo) == []                       # terminal now: nothing new
    rate = store.acceptance_by_check()['title_tag']
    assert (rate['accepted'], rate['edited'], rate['reverted'], rate['rate']) == (1, 1, 1, 0.5)


def test_verdict_appends_one_line_and_rejects_an_unknown_id(repo, capsys):
    out = seo_dir(repo)
    (out / 'report.json').write_text(json.dumps({'changes': [change('chg_aaaaaaaaaaa1', 'app/routes/a.tsx')]}))
    assert cli.main(['verdict', 'chg_aaaaaaaaaaa1', 'reject', '--reason', 'keep the tagline',
                     '--root', str(repo)]) == 0
    lines = (out / 'feedback.jsonl').read_text().splitlines()
    assert len(lines) == 1
    event = json.loads(lines[0])
    assert (event['decision'], event['source'], event['check'], event['file']) == \
        ('rejected', 'owner', 'title_tag', 'app/routes/a.tsx')
    with pytest.raises(SystemExit) as exited:            # main turns InvalidInputError into exit 2
        cli.main(['verdict', 'chg_ffffffffffff', 'accept', '--root', str(repo)])
    assert exited.value.code == 2
    assert 'unknown change id' in capsys.readouterr().err
    assert len((out / 'feedback.jsonl').read_text().splitlines()) == 1


def test_missed_record(repo, capsys):
    assert cli.main(['verdict', '--missed', '--check', 'hardcoded_content', '--file', 'app/x.tsx', '--line', '4',
                     '--root', str(repo)]) == 0
    record = json.loads((repo / 'context/seo/feedback/missed.jsonl').read_text())
    assert (record['check'], record['file'], record['line']) == ('hardcoded_content', 'app/x.tsx', 4)


def test_reconcile_before_run_is_a_cheap_no_op_and_never_raises(tmp_path, monkeypatch, capsys):
    assert reconcile_before_run(tmp_path, tmp_path / 'context' / 'seo') == []
    out = seo_dir(tmp_path)
    (out / 'feedback.jsonl').write_text('{"change_id": "chg_aaaaaaaaaaa1", "decision": "applied"}\n')
    monkeypatch.setattr(FeedbackStore, 'reconcile', lambda self, repo: 1 / 0)
    assert reconcile_before_run(tmp_path, out) == []
    assert 'feedback reconcile skipped' in capsys.readouterr().err
