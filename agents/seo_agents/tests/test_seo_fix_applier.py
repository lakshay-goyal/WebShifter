import difflib
import os
import stat

from seo_agents.seo_fix.approved_changes import load_approved_changes, unsafe_path_reason
from seo_agents.seo_fix.change_schema import normalize_change
from seo_agents.seo_fix.paths import FixPaths
from seo_agents.seo_fix.snippet_applier import SnippetApplier, _reanchor
from test_seo_fix_support import TSX, change, make_repo, write_report


def _applier(root, **kw):
    return SnippetApplier(FixPaths.for_root(root), '20261129-1530', **kw)


def test_exact_match_writes_backup_and_keeps_mode(tmp_path):
    root = make_repo(tmp_path)
    target = root / 'src' / 'product.tsx'
    os.chmod(target, 0o640)
    out = _applier(root).apply(normalize_change(change('c1', 'src/product.tsx', 'title: "Product"',
                                                       'title: formatPageTitle("Product")')))
    assert out.status == 'applied' and out.method == 'exact'
    assert 'formatPageTitle("Product")' in target.read_text()
    assert stat.S_IMODE(target.stat().st_mode) == 0o640
    backup = root / out.backup
    assert backup.read_text() == TSX
    assert out.backup.startswith('context/seo/fix-backups/20261129-1530/c1/')


def test_crlf_newlines_are_kept(tmp_path):
    root = make_repo(tmp_path)
    target = root / 'theme.php'
    target.write_bytes(b"<?php\r\nfunction a() {\r\n    return 'Shop';\r\n}\r\n")
    out = _applier(root).apply(normalize_change(change('c1', 'theme.php', "function a() {\n    return 'Shop';",
                                                       "function a() {\n    return 'Heeman';")))
    assert out.status == 'applied'
    assert target.read_bytes() == b"<?php\r\nfunction a() {\r\n    return 'Heeman';\r\n}\r\n"


def test_whitespace_drift_match(tmp_path):
    root = make_repo(tmp_path)
    old = 'export function meta() {\n    return [{ title: "Product" }];\n}'   # 4 spaces; the file has 2
    out = _applier(root).apply(normalize_change(change('c1', 'src/product.tsx', old, 'export const meta = 1;', 3)))
    assert out.status == 'applied' and out.method == 'whitespace'
    assert 'export const meta = 1;' in (root / 'src' / 'product.tsx').read_text()
    assert 'return [{ title' not in (root / 'src' / 'product.tsx').read_text()


def _variant_with_ratio(base: str, lo: float, hi: float) -> str:
    """Mutate `base` character by character until its ratio to `base` falls into [lo, hi]."""
    chars = list(base)
    for i in range(len(chars) - 1, -1, -1):
        if chars[i].isalpha():
            chars[i] = 'Z'
            ratio = difflib.SequenceMatcher(None, ''.join(chars), base, autojunk=False).ratio()
            if lo <= ratio <= hi:
                return ''.join(chars)
    raise AssertionError('no variant found')


BODY = ('  const shop = useShop();\n  const product = useProduct(shop.handle);\n'
        '  const variants = product.variants.nodes;\n  return renderProductCard(product, variants);')


def test_reanchor_accepts_095(tmp_path):
    root = make_repo(tmp_path)
    file_text = '// header\n' * 5 + BODY + '\n' + '// footer\n' * 5
    (root / 'src' / 'card.tsx').write_text(file_text)
    old = _variant_with_ratio(BODY, 0.94, 0.96)
    assert old not in file_text
    out = _applier(root).apply(normalize_change(change('c1', 'src/card.tsx', old, '  return null;', 6)))
    assert out.status == 'applied' and out.method == 'reanchor'
    assert 0.94 <= out.ratio <= 0.96
    assert (root / 'src' / 'card.tsx').read_text() == '// header\n' * 5 + '  return null;\n' + '// footer\n' * 5


def test_reanchor_rejects_085(tmp_path):
    root = make_repo(tmp_path)
    file_text = '// header\n' * 5 + BODY + '\n' + '// footer\n' * 5
    (root / 'src' / 'card.tsx').write_text(file_text)
    old = _variant_with_ratio(BODY, 0.84, 0.86)
    out = _applier(root).apply(normalize_change(change('c1', 'src/card.tsx', old, '  return null;', 6)))
    assert out.status == 'conflict' and out.reason == 'not-found'
    assert (root / 'src' / 'card.tsx').read_text() == file_text


def test_reanchor_needs_margin_over_runner_up():
    body = 'alpha beta gamma delta\nepsilon zeta eta theta'
    text = body + '\n// x\n// y\n' + body + '\n'
    span, ratio, reason = _reanchor(text, body.replace('theta', 'thetZ'), None)
    assert span is None and reason == 'ambiguous'


def test_ambiguous_occurrences(tmp_path):
    root = make_repo(tmp_path)
    (root / 'src' / 'dup.tsx').write_text('a\nX\nb\nc\nX\nd\n')
    applier = _applier(root)
    tie = applier.apply(normalize_change(change('c1', 'src/dup.tsx', 'X', 'Y', 3)))   # lines 2 and 5: 1 vs 2
    assert tie.status == 'applied' and tie.method == 'anchor'
    assert (root / 'src' / 'dup.tsx').read_text() == 'a\nY\nb\nc\nX\nd\n'
    (root / 'src' / 'dup2.tsx').write_text('X\nb\nX\n')
    out = applier.apply(normalize_change(change('c2', 'src/dup2.tsx', 'X', 'Y', 2)))
    assert out.status == 'conflict' and out.reason == 'ambiguous'
    no_anchor = applier.apply(normalize_change(change('c3', 'src/dup2.tsx', 'X', 'Y')))
    assert no_anchor.status == 'conflict' and no_anchor.reason == 'ambiguous'


def test_context_lines_disambiguate(tmp_path):
    root = make_repo(tmp_path)
    (root / 'src' / 'dup.tsx').write_text('one\nX\ntwo\nX\nthree\n')
    raw = {'id': 'chg_aaaaaaaaaaaa', 'status': 'approved', 'op': 'replace_snippet',
           'code': {'file': 'src/dup.tsx', 'old_snippet': 'X', 'new_snippet': 'Y', 'context_before': 'two\n',
                    'context_after': '\nthree', 'file_sha256': 'x' * 64}}
    out = _applier(root).apply(normalize_change(raw))
    assert out.status == 'applied' and out.method == 'context'
    assert (root / 'src' / 'dup.tsx').read_text() == 'one\nX\ntwo\nY\nthree\n'


def test_stale_when_hash_differs_and_not_unique(tmp_path):
    root = make_repo(tmp_path)
    raw = {'id': 'chg_bbbbbbbbbbbb', 'status': 'approved', 'op': 'replace_snippet',
           'code': {'file': 'src/product.tsx', 'old_snippet': 'title: "Gone"', 'new_snippet': 'zzz_new',
                    'file_sha256': '0' * 64}}
    out = _applier(root).apply(normalize_change(raw))
    assert out.status == 'stale'


def test_already_applied(tmp_path):
    root = make_repo(tmp_path)
    out = _applier(root).apply(normalize_change(change('c1', 'src/product.tsx', 'title: "Old"',
                                                       'title: "Product"')))
    assert out.status == 'already_applied'
    assert (root / 'src' / 'product.tsx').read_text() == TSX


def test_path_outside_root_is_refused(tmp_path):
    root = make_repo(tmp_path)
    (tmp_path / 'outside.tsx').write_text('title: "Product"')
    report = write_report(root, [change('evil', '../outside.tsx', 'title', 'pwned'),
                                 change('git', '.git/config', 'a', 'b'),
                                 change('nm', 'node_modules/x/index.js', 'a', 'b'),
                                 change('seo', 'context/seo/report.json', 'a', 'b')])
    changes = {c.id: c for c in load_approved_changes(report, root=root)}
    assert changes['evil'].invalid == 'outside-root'
    assert {changes[k].invalid for k in ('git', 'nm', 'seo')} == {'forbidden-path'}
    out = _applier(root).apply(changes['evil'])
    assert out.status == 'conflict' and out.reason == 'outside-root'
    assert (tmp_path / 'outside.tsx').read_text() == 'title: "Product"'
    assert unsafe_path_reason(root, '/etc/passwd') == 'outside-root'


def test_create_file_refuses_overwrite_and_restore_deletes(tmp_path):
    root = make_repo(tmp_path)
    applier = _applier(root)
    exists = applier.apply(normalize_change({'id': 'n1', 'op': 'create_file', 'file': 'theme.php',
                                             'new_snippet': 'x'}))
    assert exists.status == 'conflict' and exists.reason == 'exists'
    made = applier.apply(normalize_change({'id': 'n2', 'op': 'create_file', 'file': 'app/lib/seo.ts',
                                           'new_snippet': 'export {};\n'}))
    assert made.status == 'applied' and (root / 'app/lib/seo.ts').read_text() == 'export {};\n'
    applier.restore('n2')
    assert not (root / 'app/lib/seo.ts').exists()


def test_admin_binding_writes_migration_never_runs_it(tmp_path):
    root = make_repo(tmp_path)
    raw = change('bind', 'src/product.tsx', 'title: "Product"', 'title: product.seo.title',
                 op='admin_binding', migration={'resource': 'product', 'field': 'seo.title', 'value': 'Rings'})
    out = _applier(root).apply(normalize_change(raw))
    assert out.status == 'applied'
    assert out.migration == 'context/seo/admin-migration/20261129-1530-bind.json'
    assert '"executed": false' in (root / out.migration).read_text()


def test_convert_asset_without_encoder_is_skipped(tmp_path, monkeypatch):
    root = make_repo(tmp_path)
    (root / 'hero.png').write_bytes(b'\x89PNG')
    monkeypatch.setenv('PATH', str(tmp_path / 'empty-bin'))
    out = _applier(root).apply(normalize_change({'id': 'img', 'op': 'convert_asset',
                                                 'asset': {'src': 'hero.png', 'dest': 'hero.webp'}}))
    assert out.status == 'skipped' and out.reason == 'no-encoder'
    assert not (root / 'hero.webp').exists()


def test_dry_run_writes_nothing(tmp_path):
    root = make_repo(tmp_path)
    out = _applier(root, dry_run=True).apply(normalize_change(change('c1', 'src/product.tsx', 'title: "Product"',
                                                                     'x')))
    assert out.status == 'applied' and out.backup is None
    assert (root / 'src' / 'product.tsx').read_text() == TSX
    assert not (root / 'context').exists()
