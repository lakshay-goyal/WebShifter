"""LocalCheckout (the `prepare` step): resolves the client path and reads commit / branch / dirty with git."""

import shutil
import subprocess

import pytest

from seo_agents.seo_pipeline.local_checkout import LocalCheckout
from seo_agents.shared.errors.exceptions import InvalidInputError

needs_git = pytest.mark.skipif(shutil.which('git') is None, reason='git is not installed')


def git(root, *args):
    subprocess.run(['git', '-C', str(root), *args], check=True, capture_output=True, timeout=15)


@needs_git
def test_git_repository_records_sha_branch_and_dirty(tmp_path):
    git(tmp_path, 'init', '-q', '-b', 'main')
    git(tmp_path, 'config', 'user.email', 'test@example.com')
    git(tmp_path, 'config', 'user.name', 'Test')
    (tmp_path / 'index.html').write_text('<h1>hi</h1>')
    git(tmp_path, 'add', '.')
    git(tmp_path, 'commit', '-q', '-m', 'init')
    facts = LocalCheckout().prepare(tmp_path)
    assert facts['repo_path'] == str(tmp_path.resolve())
    assert len(facts['commit_sha']) == 40
    assert facts['branch'] == 'main'
    assert facts['dirty'] is False
    (tmp_path / 'new.txt').write_text('untracked')
    assert LocalCheckout().prepare(tmp_path)['dirty'] is True


def test_plain_folder_has_no_git_facts(tmp_path, monkeypatch):
    monkeypatch.setenv('GIT_CEILING_DIRECTORIES', str(tmp_path.parent))
    facts = LocalCheckout().prepare(tmp_path)
    assert (facts['commit_sha'], facts['branch'], facts['dirty']) == (None, None, None)


def test_missing_path_is_invalid_input(tmp_path):
    with pytest.raises(InvalidInputError, match='not a directory'):
        LocalCheckout().prepare(tmp_path / 'missing')
    (tmp_path / 'file.txt').write_text('x')
    with pytest.raises(InvalidInputError):
        LocalCheckout().prepare(tmp_path / 'file.txt')
