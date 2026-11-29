"""Score the codebase-exploration site model against the golden fixtures in tests/fixtures/sites/.

Each fixture is a tiny repository for one framework plus `expected.json`
(statically determinable truth). The scorer runs `explore_site(render=False)` on
a copy of the fixture (without expected.json) and measures:

- framework fingerprint match;
- URL recall / precision (trailing slash, `.html`, `/index` and placeholder syntax
  `[x]`, `[...x]`, `:x`, `{x}`, `<type:x>` are normalised);
- head fields (title, description, canonical) exact match after text normalisation;
- headings (level + text) and links (href + anchor) precision / recall;
- images (src + alt) accuracy;
- edit attribution: file matches and line within +/-1;
- template accuracy: `pages[].template` (source file) matches the model page's `template`;
- forbidden: `excluded_urls` the model must not emit, and `forbidden_headings` that must not
  appear on any non-404 page (e.g. ErrorBoundary output).

Only keys present in expected.json are scored. Actual items with a null value
(runtime/CMS-only) are ignored for precision.

Hermetic by default: no model calls (SEO_GAP_WORKERS=0, OPENROUTER_API_KEY removed), no network lenses,
and gap/adapter caches point at a temporary directory instead of ~/.cache. `--allow-llm` opts out.

    PYTHONPATH=src python scripts/score_fixtures.py [--fixture NAME ...] [--json out.json]

Defect mode (`--defects`, spec E5): the seeded-defect benchmark in tests/fixtures/benchmark/<name>/defects.json.
The deterministic checks run hermetically on each fixture (seo_pipeline.local_audit.audit_findings); every planted
defect must be found by its check at its file + locator, every matched change is applied to a temp copy with the
seo-fix applier and the checks re-run (the defect must be gone), and clean decoys must produce no finding.

    uv run python scripts/score_fixtures.py --defects [--split dev|holdout|all] [--with-model] [--json out.json]
"""

from __future__ import annotations

import argparse
import contextlib
from collections import defaultdict
import html
import os
import json
import re
import shutil
import sys
import tempfile
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / 'tests' / 'fixtures' / 'sites'
BENCHMARK = ROOT / 'tests' / 'fixtures' / 'benchmark'
DEFECT_TARGETS = {'f1_min_per_check': 0.80, 'fix_pass_rate': 0.85, 'decoy_fp_max': 0}
HEAD_FIELDS = ('title', 'description', 'canonical')
TARGETS = {'url_recall': 0.98, 'head_accuracy': 0.97, 'attribution_accuracy': 0.90, 'template_accuracy': 0.95}


# ------------------------------------------------------------------ normalisation
def norm_text(value):
    if value is None:
        return None
    return ' '.join(html.unescape(str(value)).split()).casefold()


PLACEHOLDER = re.compile(r'\[\[?\.{0,3}[^\]/]+\]?\]|:[A-Za-z_][\w]*\??|\{[^}/]+\}|<(?:[^:>/]+:)?[^>/]+>|\*+')


def norm_url(value):
    """Comparable route/URL path: placeholders unified, no trailing slash/.html/index."""
    if value is None:
        return None
    value = str(value).strip()
    value = re.sub(r'^[a-z][a-z0-9+.-]*://[^/]+', '', value, flags=re.I)
    value = value.split('#', 1)[0].split('?', 1)[0]
    if not value.startswith('/'):
        value = '/' + value
    value = PLACEHOLDER.sub(':param', value)
    value = re.sub(r'/index(?:\.html?)?$', '/', value)
    value = re.sub(r'\.html?$', '', value)
    value = re.sub(r'/+', '/', value)
    if len(value) > 1:
        value = value.rstrip('/')
    return value or '/'


def norm_href(value):
    if value is None:
        return None
    value = str(value).strip()
    if re.match(r'^(?:mailto|tel|javascript):', value, re.I) or value.startswith('#'):
        return value
    if re.match(r'^[a-z][a-z0-9+.-]*://', value, re.I):
        return value.rstrip('/')
    return norm_url(value)


def norm_file(value):
    return str(value or '').lstrip('./').replace('\\', '/')


# ------------------------------------------------------------------ model access
def model_pages(model):
    pages = (model or {}).get('pages') or {}
    return list(pages.values()) if isinstance(pages, dict) else list(pages)


def model_framework(model):
    for container in ((model or {}).get('site') or {}, ((model or {}).get('index') or {}).get('repo') or {}, (model or {}).get('index') or {}):
        framework = container.get('framework')
        if isinstance(framework, str):
            return framework
        if isinstance(framework, dict):
            return framework.get('primary') or framework.get('name')
    return None


def field(page, name):
    value = ((page.get('head') or {}).get(name) or {})
    return value if isinstance(value, dict) else {'value': value}


def headings(page):
    return [h for h in page.get('headings') or [] if isinstance(h, dict)]


def link_rows(page):
    links = page.get('links') or {}
    rows = links.get('out') if isinstance(links, dict) else links
    return [row for row in rows or [] if isinstance(row, dict)]


def page_urls(page):
    return {norm_url(page.get(key)) for key in ('url', 'route') if page.get(key)}


def is_not_found_page(page):
    kind = str(page.get('kind') or '').casefold()
    return '404' in kind or 'not-found' in kind or 'not_found' in kind or bool(page_urls(page) & {'/404'})


# ------------------------------------------------------------------ scoring
class Tally:
    def __init__(self):
        self.hits = self.expected = self.actual = 0

    def add(self, hits, expected, actual=None):
        self.hits += hits
        self.expected += expected
        self.actual += hits if actual is None else actual

    @property
    def recall(self):
        return self.hits / self.expected if self.expected else None

    @property
    def precision(self):
        return self.hits / self.actual if self.actual else None

    def as_dict(self):
        return {'hits': self.hits, 'expected': self.expected, 'actual': self.actual,
                'recall': rounded(self.recall), 'precision': rounded(self.precision)}


def rounded(value):
    return None if value is None else round(value, 4)


def set_score(tally, expected, actual):
    expected, actual = set(expected), {item for item in actual if None not in item}
    tally.add(len(expected & actual), len(expected), len(actual))
    return sorted(map(list, expected - actual)), sorted(map(list, actual - expected))


def score_fixture(name, explore, *, keep_misses=True):
    fixture = FIXTURES / name
    expected = json.loads((fixture / 'expected.json').read_text())
    tallies = {key: Tally() for key in ('urls', 'head', 'headings', 'links', 'images', 'attribution', 'templates')}
    result = {'fixture': name, 'expected_framework': expected['framework'], 'error': None, 'misses': []}
    model = None
    with tempfile.TemporaryDirectory() as temp:
        repo = Path(temp) / name
        shutil.copytree(fixture, repo, ignore=shutil.ignore_patterns('expected.json'))
        try:
            model = explore(repo, render=False)
        except Exception as error:  # a failing fixture scores zero; the run continues
            result['error'] = type(error).__name__ + ': ' + str(error)[:500]
            result['traceback'] = traceback.format_exc()[-2000:]
    actual_framework = model_framework(model)
    result['framework'] = actual_framework
    result['framework_match'] = actual_framework == expected['framework']
    pages = model_pages(model)
    by_url, all_by_url = {}, {}
    for page in pages:
        for url in page_urls(page):
            by_url.setdefault(url, page)
            all_by_url.setdefault(url, []).append(page)
    result['forbidden'] = [u for u in expected.get('excluded_urls', []) if norm_url(u) in by_url]
    banned = {norm_text(h) for h in expected.get('forbidden_headings', [])}
    result['forbidden_headings'] = sorted({
        (page.get('url'), h.get('text')) for page in pages if banned and not is_not_found_page(page)
        for h in headings(page) if norm_text(h.get('text')) in banned})
    expected_urls = set()
    for row in expected['pages']:
        candidates = [norm_url(row['url'])] + [norm_url(u) for u in row.get('alt_urls', [])]
        expected_urls.add(candidates[0])
        page = next((by_url[c] for c in candidates if c in by_url), None)
        tallies['urls'].add(int(page is not None), 1, 0)
        if page is None:
            result['misses'].append({'url': row['url'], 'kind': 'missing-page'})
        if row.get('template'):
            # Several expected rows may share a normalised URL (`/:page`, `/:post`): any page there may match.
            got_templates = {norm_file(p.get('template')) for c in candidates for p in all_by_url.get(c, [])}
            ok = norm_file(row['template']) in got_templates
            tallies['templates'].add(int(ok), 1, 1)
            if not ok and keep_misses:
                result['misses'].append({'url': row['url'], 'field': 'template', 'expected': row['template'],
                                         'actual': sorted(t for t in got_templates if t)})
        fields = row.get('fields', {})
        for key in HEAD_FIELDS:
            if key not in fields:
                continue
            got = norm_text(field(page, key).get('value')) if page else None
            want = norm_text(fields[key])
            if key == 'canonical':
                got, want = norm_href(got), norm_href(want)
            ok = got == want
            tallies['head'].add(int(ok), 1, 1)
            if not ok and keep_misses:
                result['misses'].append({'url': row['url'], 'field': key, 'expected': fields[key], 'actual': got})
        if 'h1' in fields or 'headings' in fields:
            want = {(1, norm_text(t)) for t in fields.get('h1', [])}
            want |= {(int(level), norm_text(t)) for level, t in fields.get('headings', [])}
            got = {(h.get('level'), norm_text(h.get('text'))) for h in headings(page or {})}
            missing, extra = set_score(tallies['headings'], want, got)
            if (missing or extra) and keep_misses:
                result['misses'].append({'url': row['url'], 'field': 'headings', 'missing': missing, 'extra': extra})
        if 'links' in fields:
            want = {(norm_href(h), norm_text(a)) for h, a in fields['links']}
            got = {(norm_href(l.get('href')), norm_text(l.get('anchor') if l.get('anchor') is not None else l.get('anchor_text')))
                   for l in link_rows(page or {})}
            missing, extra = set_score(tallies['links'], want, got)
            if (missing or extra) and keep_misses:
                result['misses'].append({'url': row['url'], 'field': 'links', 'missing': missing, 'extra': extra})
        if 'images' in fields:
            want = {(norm_href(s), norm_text(a)) for s, a in fields['images']}
            got = {(norm_href(i.get('src')), norm_text(i.get('alt'))) for i in (page or {}).get('images') or [] if isinstance(i, dict)}
            missing, extra = set_score(tallies['images'], want, got)
            if (missing or extra) and keep_misses:
                result['misses'].append({'url': row['url'], 'field': 'images', 'missing': missing, 'extra': extra})
        for key, target in row.get('attribution', {}).items():
            if key == 'h1':
                edit = next((h.get('edit') for h in headings(page or {}) if h.get('level') == 1 and h.get('edit')), None)
            else:
                edit = field(page, key).get('edit') if page else None
            ok = bool(edit) and norm_file(edit.get('file')) == norm_file(target['file']) \
                and isinstance(edit.get('line'), int) and abs(edit['line'] - target['line']) <= 1
            tallies['attribution'].add(int(ok), 1, 1)
            if not ok and keep_misses:
                result['misses'].append({'url': row['url'], 'attribution': key, 'expected': target,
                                         'actual': {k: (edit or {}).get(k) for k in ('kind', 'file', 'line')} if edit else None})
    actual_urls = {url for page in pages for url in [norm_url(page.get('url'))] if url}
    alt = {norm_url(u) for row in expected['pages'] for u in row.get('alt_urls', [])}
    matched_actual = len({u for u in actual_urls if u in expected_urls or u in alt})
    tallies['urls'].actual = len(actual_urls)
    tallies['urls'].hits_precision = matched_actual
    result['url_extra'] = sorted(actual_urls - expected_urls - alt)
    result['scores'] = {key: tally.as_dict() for key, tally in tallies.items()}
    result['scores']['urls']['precision'] = rounded(matched_actual / len(actual_urls)) if actual_urls else None
    result['_tallies'] = tallies
    return result


def summarize(results):
    keys = ('urls', 'head', 'headings', 'links', 'images', 'attribution', 'templates')
    totals = {key: Tally() for key in keys}
    url_actual = url_matched = 0
    for result in results:
        for key in keys:
            tally = result['_tallies'][key]
            totals[key].add(tally.hits, tally.expected, tally.actual if key != 'urls' else 0)
        url_actual += result['_tallies']['urls'].actual
        url_matched += getattr(result['_tallies']['urls'], 'hits_precision', 0)
    summary = {key: totals[key].as_dict() for key in keys}
    summary['urls']['actual'] = url_actual
    summary['urls']['precision'] = rounded(url_matched / url_actual) if url_actual else None
    summary['framework_accuracy'] = rounded(sum(r['framework_match'] for r in results) / len(results)) if results else None
    summary['errors'] = sum(bool(r['error']) for r in results)
    summary['forbidden'] = {r['fixture']: r.get('forbidden', []) + [list(h) for h in r.get('forbidden_headings', [])]
                            for r in results if r.get('forbidden') or r.get('forbidden_headings')}
    measured = {'url_recall': summary['urls']['recall'], 'head_accuracy': summary['head']['recall'],
                'attribution_accuracy': summary['attribution']['recall'],
                'template_accuracy': summary['templates']['recall']}
    summary['targets'] = {key: {'target': TARGETS[key], 'actual': value,
                                'pass': (value is not None and value >= TARGETS[key])
                                        or (value is None and key == 'template_accuracy')}  # no templates expected
                        for key, value in measured.items()}
    return summary


def fixture_names():
    return sorted(p.name for p in FIXTURES.iterdir() if (p / 'expected.json').is_file())


def load_explore():
    sys.path.insert(0, str(ROOT / 'src'))
    from seo_agents.codebase_exploration.site_model.site_model_builder import explore_site
    return explore_site


def pct(value):
    return '  -  ' if value is None else f'{value * 100:5.1f}'


def print_table(results, summary, stream=sys.stdout):
    header = f"{'fixture':<20} {'fw':<3} {'url R':>6} {'url P':>6} {'head':>6} {'hdg R':>6} {'hdg P':>6} {'lnk R':>6} {'lnk P':>6} {'img':>6} {'attr':>6}  error"
    print(header, file=stream)
    print('-' * len(header), file=stream)
    for r in results:
        s = r['scores']
        print(f"{r['fixture']:<20} {'ok' if r['framework_match'] else 'NO':<3} {pct(s['urls']['recall']):>6} {pct(s['urls']['precision']):>6} "
              f"{pct(s['head']['recall']):>6} {pct(s['headings']['recall']):>6} {pct(s['headings']['precision']):>6} "
              f"{pct(s['links']['recall']):>6} {pct(s['links']['precision']):>6} {pct(s['images']['recall']):>6} "
              f"{pct(s['attribution']['recall']):>6}  {(r['error'] or '')[:60]}", file=stream)
    print('-' * len(header), file=stream)
    s = summary
    print(f"{'TOTAL (micro)':<20} {pct(s['framework_accuracy']):>3} {pct(s['urls']['recall']):>6} {pct(s['urls']['precision']):>6} "
          f"{pct(s['head']['recall']):>6} {pct(s['headings']['recall']):>6} {pct(s['headings']['precision']):>6} "
          f"{pct(s['links']['recall']):>6} {pct(s['links']['precision']):>6} {pct(s['images']['recall']):>6} "
          f"{pct(s['attribution']['recall']):>6}  errors={s['errors']}", file=stream)
    for key, target in s['targets'].items():
        print(f"target {key:<22} >= {target['target']:.0%}: actual {pct(target['actual']).strip()}% "
              f"{'PASS' if target['pass'] else 'FAIL'}", file=stream)


HERMETIC_ENV = {'SEO_GAP_WORKERS': '0', 'SEO_RENDER': '0', 'SEO_BUILD': '0', 'SEO_LIGHTHOUSE': '0', 'SEO_CHECK_LINKS': '0',
                'SEO_GAP_CACHE': '0'}
HERMETIC_UNSET = ('OPENROUTER_API_KEY', 'SEO_SITE_URL', 'PAGESPEED_API_KEY', 'LANGSMITH_API_KEY', 'LANGCHAIN_API_KEY')


@contextlib.contextmanager
def hermetic(enabled=True):
    """Scores must not depend on a model, the network or a warm ~/.cache: same input, same number."""
    if not enabled:
        yield
        return
    saved = {key: os.environ.get(key) for key in list(HERMETIC_ENV) + list(HERMETIC_UNSET) + ['SEO_ADAPTER_CACHE']}
    with tempfile.TemporaryDirectory() as cache:
        os.environ.update(HERMETIC_ENV)
        os.environ['SEO_ADAPTER_CACHE'] = cache
        for key in HERMETIC_UNSET:
            os.environ.pop(key, None)
        try:
            yield
        finally:
            for key, value in saved.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value


def run(names=None, explore=None, *, allow_llm=False):
    if explore is None:
        try:
            explore = load_explore()
        except (ImportError, AttributeError) as error:
            message = 'site_model.explore_site unavailable: ' + str(error)

            def explore(path, render=False):
                raise RuntimeError(message)
    with hermetic(not allow_llm):
        results = [score_fixture(name, explore) for name in (names or fixture_names())]
    return results, summarize(results)


# ------------------------------------------------------------------ seeded-defect benchmark (spec E5)
def benchmark_names():
    return sorted(p.name for p in BENCHMARK.iterdir() if (p / 'defects.json').is_file()) if BENCHMARK.is_dir() else []


def load_defects(name):
    return json.loads((BENCHMARK / name / 'defects.json').read_text())


def _locator_matches(loc, finding):
    if not loc:
        return True  # no locator: the whole file
    if 'line' in loc:
        return isinstance(finding.get('line'), int) and abs(finding['line'] - loc['line']) <= 2
    for key, value in loc.items():
        got = finding.get(key)
        if key == 'route':
            if got is not None and norm_url(got) == norm_url(value):
                return True
        elif got == value:
            return True
    return False


def matches(defect, finding):
    """Did `finding` report `defect`? Same check, same repo-relative file, and the locator: `line` within +/-2,
    else any of `symbol` / `route` (placeholder-normalised) / `selector` equal. `related_files`: other files the
    same fix creates (e.g. the new JSON-LD component or site-content module), matched on the file alone."""
    if finding.get('check') != defect.get('check'):
        return False
    file = norm_file(finding.get('file'))
    if file in {norm_file(f) for f in defect.get('related_files') or []}:
        return True
    return file == norm_file(defect.get('file')) and _locator_matches(defect.get('locator') or {}, finding)


def decoy_matches(decoy, finding):
    """Any finding (of any check) on the decoy's file and locator. A decoy `line` is matched exactly (not +/-2): it
    marks one clean line, and a planted defect may sit on the next one (origin-story.php: E04 line 9, W08 line 10)."""
    if not finding.get('file') or norm_file(finding['file']) != norm_file(decoy['file']):
        return False
    loc = decoy.get('locator') or {}
    if 'line' in loc:
        return finding.get('line') == loc['line']
    return _locator_matches(loc, finding)


def decoy_hits(spec, findings):
    return [{'defect_id': d['id'], 'check': f.get('check'), 'file': norm_file(f.get('file'))}
            for d in spec if d.get('decoy') for f in findings if decoy_matches(d, f)]


def gated(defect, with_model=False):
    """Counts toward F1 / fix pass: not a pending check, not a recorded known miss, deterministic (or --with-model)."""
    return not defect.get('decoy') and not defect.get('pending_check') and not defect.get('known_miss') \
        and (defect.get('kind') == 'deterministic' or with_model)


def in_split(defect, split):
    return split == 'all' or defect.get('split', 'dev') == split


def _new_tally():
    return {'tp': 0, 'fp': 0, 'fn': 0, 'fix_ok': 0, 'fix_n': 0}


def apply_changes(root, changes):
    """Apply proposed changes to the client copy at `root` with the seo-fix applier; returns the outcome statuses."""
    sys.path.insert(0, str(ROOT / 'src'))
    from seo_agents.seo_fix.change_schema import normalize_change
    from seo_agents.seo_fix.paths import FixPaths
    from seo_agents.seo_fix.snippet_applier import SnippetApplier
    applier = SnippetApplier(FixPaths.for_root(Path(root)), 'benchmark')
    statuses = []
    for change in changes:
        try:
            outcome = applier.apply(normalize_change(change))
            statuses.append(outcome.status + (': ' + str(outcome.reason) if getattr(outcome, 'reason', None) else ''))
        except Exception as error:  # noqa: BLE001 - a broken change is a failed fix, not a crashed benchmark
            statuses.append('error: ' + str(error)[:120])
    return statuses


BENCHMARK_METADATA = ('defects.json', 'expected.json')


def clean_copy(source, target):
    """Copy a benchmark fixture without its answer files (the checks must not read defects.json)."""
    return Path(shutil.copytree(source, target, ignore=shutil.ignore_patterns(*BENCHMARK_METADATA)))


def score_defects(name, audit, apply_change=apply_changes, *, split='all', with_model=False, lessons=None):
    """(tally per check, details) for one benchmark fixture; see the module doc."""
    spec = load_defects(name)
    with tempfile.TemporaryDirectory() as tmp:
        root = clean_copy(BENCHMARK / name, Path(tmp) / name)
        return _score_defects(name, root, spec, audit, apply_change, split=split, with_model=with_model,
                              lessons=lessons)


def _score_defects(name, root, spec, audit, apply_change, *, split, with_model, lessons):
    findings = audit(root, lessons=lessons)
    planted = [d for d in spec if not d.get('decoy')]
    scored = [d for d in planted if gated(d, with_model) and in_split(d, split)]
    tally = defaultdict(_new_tally)
    details = {'defects': {}, 'pending': [d['id'] for d in planted if d.get('pending_check')],
               'known_miss': {d['id']: d['known_miss'] for d in planted if d.get('known_miss')},
               'known_fix_miss': {d['id']: d['known_fix_miss'] for d in planted if d.get('known_fix_miss')},
               'known_miss_found': [d['id'] for d in planted if d.get('known_miss') and any(matches(d, f) for f in findings)],
               'unlocated': sum(1 for f in findings if not f.get('file')), 'findings': len(findings), 'fp': []}
    for d in scored:
        hits = [f for f in findings if matches(d, f)]
        tally[d['check']]['tp' if hits else 'fn'] += 1
        row = {'check': d['check'], 'found': bool(hits), 'fix': None}
        if hits and d.get('expected_fix_passes') and not d.get('known_fix_miss'):
            tally[d['check']]['fix_n'] += 1
            changes, seen = [], set()
            for f in hits:
                change = f.get('change')
                key = json.dumps(change, sort_keys=True, default=str) if change else None
                if change and key not in seen:
                    seen.add(key)
                    changes.append(change)
            ok, statuses = False, []
            if changes:
                with tempfile.TemporaryDirectory() as tmp:
                    copy = clean_copy(root, Path(tmp) / name)
                    statuses = apply_change(copy, changes)
                    ok = not any(matches(d, f) for f in audit(copy, lessons=lessons))
            tally[d['check']]['fix_ok'] += int(ok)
            row['fix'] = {'ok': ok, 'changes': len(changes), 'statuses': statuses}
        details['defects'][d['id']] = row
    # every located finding no planted defect explains is a false positive of its check (holdout / pending /
    # known-miss defects still explain their findings); findings without a file cannot be located or applied
    for f in findings:
        if f.get('file') and not any(matches(d, f) for d in planted):
            tally[f['check']]['fp'] += 1
            details['fp'].append({k: f.get(k) for k in ('check', 'file', 'line', 'route', 'message')})
    details['decoy_hits'] = decoy_hits(spec, findings)
    details['scored_checks'] = sorted({d['check'] for d in scored})
    return dict(tally), details


def _ratio(a, b):
    return rounded(a / b) if b else None


def per_check_prf(tally):
    """{check: tp, fp, fn, precision, recall, f1, fix_ok, fix_n} plus 'micro' over every check."""
    out, total = {}, _new_tally()
    for check, t in sorted(tally.items()):
        p, r = _ratio(t['tp'], t['tp'] + t['fp']), _ratio(t['tp'], t['tp'] + t['fn'])
        f1 = rounded(2 * p * r / (p + r)) if p and r else 0.0
        out[check] = {**t, 'precision': p if p is not None else 0.0, 'recall': r if r is not None else 0.0, 'f1': f1}
        for key in total:
            total[key] += t[key]
    p, r = _ratio(total['tp'], total['tp'] + total['fp']), _ratio(total['tp'], total['tp'] + total['fn'])
    micro = {'precision': p or 0.0, 'recall': r or 0.0, 'f1': rounded(2 * p * r / (p + r)) if p and r else 0.0}
    return out, micro, total


def load_audit():
    sys.path.insert(0, str(ROOT / 'src'))
    from seo_agents.seo_pipeline.local_audit import audit_findings
    return audit_findings


def run_defects(split='all', with_model=False, lessons=None, *, names=None, audit=None):
    """Score every benchmark fixture: {'by_check', 'micro', 'fix_pass_rate', 'decoy_hits', 'pending', 'fixtures',
    'split'}. by_check covers the checks that own at least one scored defect (false positives of other checks are in
    fixtures[name]['fp'])."""
    audit = audit or load_audit()
    merged, fixtures, hits, pending, scored_checks = defaultdict(_new_tally), {}, [], [], set()
    with hermetic():
        for name in names or benchmark_names():
            tally, details = score_defects(name, audit, split=split, with_model=with_model, lessons=lessons)
            for check, t in tally.items():
                for key in t:
                    merged[check][key] += t[key]
            scored_checks.update(details['scored_checks'])
            hits += [{**h, 'fixture': name} for h in details['decoy_hits']]
            pending += details['pending']
            fixtures[name] = details
    by_check, micro, total = per_check_prf({c: t for c, t in merged.items() if c in scored_checks})
    return {'by_check': by_check, 'micro': micro, 'fix_pass_rate': _ratio(total['fix_ok'], total['fix_n']),
            'decoy_hits': [{k: h[k] for k in ('defect_id', 'check', 'file')} for h in hits],
            'pending': sorted(pending), 'fixtures': fixtures, 'split': split}


def print_defects(result, stream=sys.stdout):
    print(f"{'check':<22} {'tp':>3} {'fp':>3} {'fn':>3} {'P':>6} {'R':>6} {'F1':>6} {'fix':>7}", file=stream)
    for check, r in result['by_check'].items():
        print(f"{check:<22} {r['tp']:>3} {r['fp']:>3} {r['fn']:>3} {pct(r['precision']):>6} {pct(r['recall']):>6} "
              f"{pct(r['f1']):>6} {r['fix_ok']:>3}/{r['fix_n']:<3}", file=stream)
    m = result['micro']
    print(f"micro P {pct(m['precision'])} R {pct(m['recall'])} F1 {pct(m['f1'])}  fix pass "
          f"{pct(result['fix_pass_rate'])}  decoy hits {len(result['decoy_hits'])}  pending {result['pending']}  "
          f"split {result['split']}", file=stream)
    for name, f in result['fixtures'].items():
        if f['known_miss']:
            print(f"{name} known misses: {f['known_miss']}", file=stream)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--fixture', action='append', help='Score only this fixture (repeatable)')
    parser.add_argument('--json', type=Path, help='Write full results JSON here')
    parser.add_argument('--misses', action='store_true', help='Print every miss')
    parser.add_argument('--allow-llm', action='store_true', help='Let LLM gap resolution (LlmGapResolver) call the configured model (not hermetic)')
    parser.add_argument('--defects', action='store_true', help='Score the seeded-defect benchmark (tests/fixtures/benchmark)')
    parser.add_argument('--split', choices=('dev', 'holdout', 'all'), default='all', help='Defect split to score (--defects)')
    parser.add_argument('--with-model', action='store_true', help='Also score kind=model defects (--defects)')
    args = parser.parse_args(argv)
    if args.defects:
        result = run_defects(args.split, args.with_model)
        print_defects(result)
        if args.json:
            args.json.write_text(json.dumps(result, indent=2, ensure_ascii=False, default=str) + '\n')
        return 0
    results, summary = run(args.fixture, allow_llm=args.allow_llm)
    print_table(results, summary)
    if args.misses:
        for r in results:
            for miss in r['misses']:
                print(r['fixture'], json.dumps(miss, ensure_ascii=False))
    if args.json:
        payload = {'summary': summary, 'fixtures': [{k: v for k, v in r.items() if k != '_tallies'} for r in results]}
        args.json.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
