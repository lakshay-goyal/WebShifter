"""Verification layer (verification/) and error layer (errors/): messages, exception types and CLI exit codes."""

import os
import re
from types import SimpleNamespace
from unittest import mock

import pytest

from seo_agents.shared.errors import (EXIT_INVALID_INPUT, CommandFailedError, ConfigurationError, InvalidInputError,
                               PreconditionError, attempt, describe_error, exit_on_error, labelled_error, log_failure,
                               reject_input, require_success)
from seo_agents.keyword_research.keyword_research_workflow import KeywordResearchConfigError
from seo_agents.shared.precondition_verifiers import EnvironmentVerifier, InputVerifier


# ---------------------------------------------------------------- errors/
def test_describe_and_label_errors():
    error = ValueError('x' * 10)
    assert describe_error(error) == 'ValueError: ' + 'x' * 10
    assert describe_error(error, 3) == 'ValueError: xxx'
    assert labelled_error('keywords', error, 3) == 'keywords: ValueError: xxx'


def test_log_failure_logs_and_returns_the_message(capsys):
    assert log_failure('onpage', RuntimeError('boom')) == 'onpage: RuntimeError: boom'
    assert 'onpage: RuntimeError: boom' in capsys.readouterr().out


def test_attempt_records_and_returns_default():
    errors = []
    assert attempt(lambda: 1 / 0, 'expand', errors, default='d') == 'd'
    assert errors == ['expand: ZeroDivisionError: division by zero']
    assert attempt(lambda: 5, 'expand', errors) == 5 and len(errors) == 1


def test_require_success():
    ok = SimpleNamespace(success=True)
    assert require_success(ok, 'unused') is ok
    failed = SimpleNamespace(success=False, stdout='out', stderr='err')
    with pytest.raises(CommandFailedError) as raised:
        require_success(failed, 'Clone failed:\n', include_output=True)
    assert str(raised.value) == 'Clone failed:\nouterr'
    assert raised.value.result is failed and isinstance(raised.value, RuntimeError)
    with pytest.raises(CommandFailedError, match='^no output$'):
        require_success(failed, 'no output')


def test_exit_on_error_only_converts_the_given_types():
    with pytest.raises(SystemExit) as raised, exit_on_error(ConfigurationError):
        raise ConfigurationError('missing key')
    assert raised.value.code == 'missing key'
    with pytest.raises(ValueError), exit_on_error(ConfigurationError):
        raise ValueError('not converted')


def test_exit_on_error_with_a_code_prints_one_line(capsys):
    with pytest.raises(SystemExit) as raised, exit_on_error(InvalidInputError, code=EXIT_INVALID_INPUT):
        raise InvalidInputError('x is not a directory')
    assert raised.value.code == 2
    assert capsys.readouterr().err == 'error: x is not a directory\n'


def test_reject_input_logs_and_returns_exit_code(capsys):
    assert reject_input('bad url') == EXIT_INVALID_INPUT == 2
    assert 'error: bad url' in capsys.readouterr().out


def test_exception_types_keep_their_builtin_bases():
    assert issubclass(InvalidInputError, ValueError)
    assert all(issubclass(e, RuntimeError) for e in (ConfigurationError, PreconditionError, CommandFailedError))
    assert issubclass(KeywordResearchConfigError, ConfigurationError)


# ---------------------------------------------------------------- verification/
def test_environment_verifier():
    verifier = EnvironmentVerifier()
    assert not hasattr(verifier, 'github_token')
    with mock.patch.dict(os.environ, {}, clear=True), pytest.raises(KeywordResearchConfigError, match='no key'):
        verifier.require('OPENROUTER_API_KEY', 'no key', error=KeywordResearchConfigError)


def test_input_verifier_paths():
    verifier = InputVerifier()
    assert verifier.verify_relative_path('seo_reports/a.json') == 'seo_reports/a.json'
    for bad in ('', '/abs', 'a/../b', 'a\0b'):
        with pytest.raises(InvalidInputError, match='must stay inside the repository'):
            verifier.verify_relative_path(bad)


def test_environment_verifier_settings_and_credentials():
    verifier = EnvironmentVerifier()
    assert verifier.positive_int('OPENROUTER_MAX_TOKENS', 7) == 7
    with mock.patch.dict(os.environ, {}, clear=True):
        assert verifier.positive_int('OPENROUTER_MAX_TOKENS') == 32768     # the value in utils/config.py
    with mock.patch.dict(os.environ, {'OPENROUTER_MAX_TOKENS': '10'}):
        assert verifier.positive_int('OPENROUTER_MAX_TOKENS') == 10
    for value in ('', 'abc', '0', '-1'):
        with mock.patch.dict(os.environ, {'OPENROUTER_MAX_TOKENS': value}), \
                pytest.raises(ValueError, match='^OPENROUTER_MAX_TOKENS must be a positive integer$'):
            verifier.positive_int('OPENROUTER_MAX_TOKENS')
    verifier.require_credentials(True, 'gsc', RuntimeError)
    with pytest.raises(RuntimeError, match='^gsc: credentials not configured$'):
        verifier.require_credentials(False, 'gsc', RuntimeError)


def test_site_model_dir_must_hold_an_index(tmp_path):
    with pytest.raises(FileNotFoundError, match='No site model index.json under'):
        InputVerifier().verify_site_model_dir(tmp_path, tmp_path)
    (tmp_path / 'index.json').write_text('{}')
    InputVerifier().verify_site_model_dir(tmp_path, tmp_path)


def test_environment_verifier_bounds_flags_and_model_policy():
    verifier = EnvironmentVerifier()
    assert verifier.bounded_int('SEO_MAX_PAGES', 3, 0, 500) == 3
    with mock.patch.dict(os.environ, {}, clear=True):
        assert verifier.bounded_int('SEO_MAX_PAGES', None, 0, 500) == 200    # the value in utils/config.py
    with pytest.raises(ValueError, match='^SEO_MAX_PAGES must be an integer from 0 to 500$'):
        verifier.bounded_int('SEO_MAX_PAGES', 501, 0, 500)
    with mock.patch.dict(os.environ, {'SEO_ALLOW_LARGE': '1'}), pytest.raises(RuntimeError, match='needs a model'):
        verifier.forbid_flag('SEO_ALLOW_LARGE', 'needs a model', error=RuntimeError)
    with mock.patch.dict(os.environ, {'SEO_ALLOW_LARGE': ''}):
        with pytest.raises(ValueError, match='offline-only'):
            verifier.verify_model_tier('large')
        verifier.verify_model_tier('large', allow_large=True)
        verifier.verify_model_tier('mid')
    with pytest.raises(ValueError, match='^Invalid OPENROUTER_REASONING_EFFORT$'):
        verifier.verify_reasoning_effort('ultra', {'low', 'high'})


def test_input_verifier_choices_and_snapshot():
    verifier = InputVerifier()
    with pytest.raises(ValueError, match='^Unknown exploration category: x$'):
        verifier.verify_choice('x', {'metadata'}, 'Unknown exploration category: x', error=ValueError)
    with pytest.raises(ValueError, match='No captured textual source'):
        verifier.verify_source_captured({'files': []})


def test_close_quietly_drops_cleanup_failures_only():
    from seo_agents.shared.errors import close_quietly
    calls = []
    close_quietly(lambda: calls.append('closed'))
    close_quietly(None)
    close_quietly(mock.Mock(side_effect=RuntimeError('already closed')))
    assert calls == ['closed']
    with pytest.raises(KeyboardInterrupt):
        close_quietly(mock.Mock(side_effect=KeyboardInterrupt))


def test_spend_cap_hint_and_narrow_close():
    verifier = EnvironmentVerifier()
    verifier.verify_spend_cap(0.5, None, 'dataforseo', RuntimeError)
    verifier.verify_spend_cap(0.5, 1.0, 'dataforseo', RuntimeError)
    with pytest.raises(RuntimeError, match=re.escape('dataforseo: SEO_KEYWORD_MAX_SPEND reached (1.2346 USD)')):
        verifier.verify_spend_cap(1.23456, 1.0, 'dataforseo', RuntimeError)
    failed = SimpleNamespace(success=False, stdout='o', stderr='e')
    with pytest.raises(CommandFailedError, match='^Tool install failed\noe\nretry by hand$'):
        require_success(failed, 'Tool install failed\n', include_output=True, hint='\nretry by hand')
    from seo_agents.shared.errors import close_quietly
    close_quietly(mock.Mock(side_effect=OSError('gone')), ignore=OSError)
    with pytest.raises(ValueError):
        close_quietly(mock.Mock(side_effect=ValueError('not ignored')), ignore=OSError)
