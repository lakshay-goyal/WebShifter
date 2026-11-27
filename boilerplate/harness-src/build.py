#!/usr/bin/env python3
"""Single source for the agent harness Markdown shared by the Shopify and WordPress boilerplates.

The source tree mirrors each boilerplate's ``.agents/`` folder::

    boilerplate/harness-src/skills/<skill>/SKILL.md     -> <boilerplate>/.agents/skills/<skill>/SKILL.md
    boilerplate/harness-src/skills/<skill>/references/* -> <boilerplate>/.agents/skills/<skill>/references/*
    boilerplate/harness-src/skills/*.md                 -> <boilerplate>/.agents/skills/*.md
    boilerplate/harness-src/harness/*.md                -> <boilerplate>/.agents/harness/*.md

Lines shared by both platforms are written once. Platform-specific lines sit inside
blocks whose markers occupy whole lines::

    <!-- platform:shopify -->
    Shopify-only line(s)
    <!-- /platform -->
    <!-- platform:wordpress -->
    WordPress-only line(s)
    <!-- /platform -->

A file that exists for only some platforms starts with a directive line, which is
not written to the output::

    <!-- harness-src platforms=wordpress -->

``noeol=<platform,...>`` in the same directive records outputs without a final newline.

Each boilerplate stays self-contained (create-client.sh copies one of them), so the
generated files remain committed there. Edit the source here, then run ``build.py``.

    python3 boilerplate/harness-src/build.py                      # write targets from source
    python3 boilerplate/harness-src/build.py --check              # fail on drift (CI/tests)
    python3 boilerplate/harness-src/build.py --seed-from-targets  # rebuild source from targets

Use ``--seed-from-targets`` once after merging branches that edited the generated
files directly; it reverse-merges the two boilerplates and overwrites this source.
"""
import argparse
import difflib
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
BOILERPLATE = HERE.parent
PLATFORMS = ('shopify', 'wordpress')
DEFAULT_TARGETS = {p: BOILERPLATE / (p + '-boilerplate') / '.agents' for p in PLATFORMS}
# Managed Markdown, as (directory relative to .agents, recursive?). Everything else is untouched.
SCOPES = (('skills', True), ('harness', False))

OPEN = re.compile(r'^<!-- platform:([a-z,]+) -->$')
CLOSE = '<!-- /platform -->'
DIRECTIVE = re.compile(r'^<!-- harness-src((?: [a-z]+=[a-z,]*)*) -->$')


class SourceError(ValueError):
    pass


def managed_files(agents_root):
    """Relative POSIX paths of every managed Markdown file under one .agents folder."""
    agents_root = Path(agents_root)
    found = []
    for folder, recursive in SCOPES:
        base = agents_root / folder
        if not base.is_dir():
            continue
        for path in (base.rglob('*.md') if recursive else base.glob('*.md')):
            if path.is_file() and not any(p.is_symlink() for p in [path, *path.parents] if p != agents_root and agents_root in p.parents):
                found.append(path.relative_to(agents_root).as_posix())
    return sorted(found)


def source_files(source_root):
    return managed_files(source_root)


def split_lines(text):
    """Return (lines without terminators, ends_with_newline)."""
    if text == '':
        return [], True
    if text.endswith('\n'):
        return text[:-1].split('\n'), True
    return text.split('\n'), False


def join_lines(lines, eol):
    if not lines:
        return ''
    return '\n'.join(lines) + ('\n' if eol else '')


def parse_directive(line):
    match = DIRECTIVE.match(line)
    if not match:
        return None
    options = {}
    for item in match.group(1).split():
        key, _, value = item.partition('=')
        if key not in ('platforms', 'noeol'):
            raise SourceError('Unknown harness-src option: ' + key)
        values = [v for v in value.split(',') if v]
        unknown = set(values) - set(PLATFORMS)
        if unknown:
            raise SourceError('Unknown platform in directive: ' + ', '.join(sorted(unknown)))
        options[key] = values
    return options


def render(text, platform, name='<source>'):
    """Render one source text for a platform. Returns None when the file is not generated for it."""
    if platform not in PLATFORMS:
        raise SourceError('Unknown platform: ' + platform)
    lines, _ = split_lines(text)
    options = {}
    if lines:
        parsed = parse_directive(lines[0])
        if parsed is not None:
            options = parsed
            lines = lines[1:]
    if platform not in options.get('platforms', PLATFORMS):
        return None
    out, active = [], None
    for number, line in enumerate(lines, start=2 if options else 1):
        opened = OPEN.match(line)
        if opened:
            if active is not None:
                raise SourceError(f'{name}:{number}: nested platform block')
            active = opened.group(1).split(',')
            if set(active) - set(PLATFORMS):
                raise SourceError(f'{name}:{number}: unknown platform {opened.group(1)}')
            continue
        if line == CLOSE:
            if active is None:
                raise SourceError(f'{name}:{number}: closing marker without an open block')
            active = None
            continue
        if active is None or platform in active:
            out.append(line)
    if active is not None:
        raise SourceError(f'{name}: unclosed platform block')
    return join_lines(out, platform not in options.get('noeol', []))


def _is_marker(line):
    return bool(OPEN.match(line) or line == CLOSE or DIRECTIVE.match(line))


def _block(platform, lines):
    return ['<!-- platform:' + platform + ' -->', *lines, CLOSE] if lines else []


def merge(texts, name='<target>'):
    """Reverse-merge per-platform texts ({platform: text or None}) into one source text."""
    present = [p for p in PLATFORMS if texts.get(p) is not None]
    if not present:
        raise SourceError(name + ': no platform has this file')
    split = {p: split_lines(texts[p]) for p in present}
    for platform, (lines, _) in split.items():
        for number, line in enumerate(lines, 1):
            if _is_marker(line):
                raise SourceError(f'{name} ({platform}):{number}: line looks like a harness-src marker')
    options = []
    if len(present) != len(PLATFORMS):
        options.append('platforms=' + ','.join(present))
    noeol = [p for p in present if not split[p][1]]
    if noeol:
        options.append('noeol=' + ','.join(noeol))
    header = ['<!-- harness-src ' + ' '.join(options) + ' -->'] if options else []
    if len(present) == 1:
        body = split[present[0]][0]
    else:
        left, right = split[PLATFORMS[0]][0], split[PLATFORMS[1]][0]
        body = _merge_two(left, right)
    if not body and not header:
        return ''
    return '\n'.join(header + body) + '\n'


def _merge_two(left, right):
    matcher = difflib.SequenceMatcher(None, left, right, autojunk=False)
    ops = [list(op) for op in matcher.get_opcodes()]
    merged = []
    for index, op in enumerate(ops):
        tag, i1, i2, j1, j2 = op
        after_change = bool(merged) and merged[-1][0] != 'equal'
        # A blank-only run between two changes joins them, so blocks hold whole paragraphs.
        bridge = (tag == 'equal' and after_change and index + 1 < len(ops)
                  and ops[index + 1][0] != 'equal' and not any(line.strip() for line in left[i1:i2]))
        if after_change and (tag != 'equal' or bridge):
            merged[-1][0], merged[-1][2], merged[-1][4] = 'replace', i2, j2
            continue
        merged.append(op)
    body = []
    for tag, i1, i2, j1, j2 in merged:
        if tag == 'equal':
            body.extend(left[i1:i2])
        else:
            body.extend(_block(PLATFORMS[0], left[i1:i2]))
            body.extend(_block(PLATFORMS[1], right[j1:j2]))
    return body


def plan(source_root, targets):
    """Return (expected {platform: {rel: text}}, errors)."""
    source_root = Path(source_root)
    expected = {p: {} for p in targets}
    errors = []
    for rel in source_files(source_root):
        text = (source_root / rel).read_text(encoding='utf-8')
        for platform in targets:
            try:
                rendered = render(text, platform, rel)
            except SourceError as exc:
                errors.append(str(exc))
                break
            if rendered is not None:
                expected[platform][rel] = rendered
    return expected, errors


def drift(source_root, targets):
    """List human-readable differences between rendered source and committed targets."""
    expected, errors = plan(source_root, targets)
    problems = list(errors)
    for platform, root in targets.items():
        root = Path(root)
        actual = set(managed_files(root))
        for rel, text in sorted(expected[platform].items()):
            path = root / rel
            if not path.is_file():
                problems.append(f'{platform}: missing generated file .agents/{rel}')
            elif path.read_text(encoding='utf-8') != text:
                problems.append(f'{platform}: .agents/{rel} differs from harness-src')
        for rel in sorted(actual - set(expected[platform])):
            problems.append(f'{platform}: .agents/{rel} has no harness-src source')
    return problems


def build(source_root, targets, prune=False):
    expected, errors = plan(source_root, targets)
    if errors:
        raise SourceError('\n'.join(errors))
    written, orphans = [], []
    for platform, root in targets.items():
        root = Path(root)
        for rel, text in sorted(expected[platform].items()):
            path = root / rel
            if path.is_file() and path.read_text(encoding='utf-8') == text:
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8')
            written.append(f'{platform}: .agents/{rel}')
        for rel in sorted(set(managed_files(root)) - set(expected[platform])):
            if prune:
                (root / rel).unlink()
                written.append(f'{platform}: removed .agents/{rel}')
            else:
                orphans.append(f'{platform}: .agents/{rel}')
    return written, orphans


def seed(source_root, targets):
    """Overwrite the source tree from the committed targets (reverse merge)."""
    source_root = Path(source_root)
    names = sorted(set().union(*(managed_files(root) for root in targets.values())))
    changed = []
    for rel in names:
        texts = {}
        for platform, root in targets.items():
            path = Path(root) / rel
            texts[platform] = path.read_text(encoding='utf-8') if path.is_file() else None
        text = merge(texts, rel)
        path = source_root / rel
        if not path.is_file() or path.read_text(encoding='utf-8') != text:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8')
            changed.append(rel)
    for rel in sorted(set(source_files(source_root)) - set(names)):
        (source_root / rel).unlink()
        changed.append(rel + ' (removed)')
    for folder in sorted((p for p in source_root.rglob('*') if p.is_dir()), reverse=True):
        if not any(folder.iterdir()):
            folder.rmdir()
    return changed


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='report drift between source and targets; exit 1 on drift')
    mode.add_argument('--seed-from-targets', action='store_true', help='rebuild the source from both boilerplates (after a merge)')
    parser.add_argument('--prune', action='store_true', help='when building, delete managed target files that have no source')
    parser.add_argument('--source', type=Path, default=HERE)
    for platform in PLATFORMS:
        parser.add_argument('--' + platform, type=Path, default=DEFAULT_TARGETS[platform],
                            help=f'{platform} .agents folder (default: %(default)s)')
    args = parser.parse_args(argv)
    targets = {p: getattr(args, p) for p in PLATFORMS}
    try:
        if args.check:
            problems = drift(args.source, targets)
            for line in problems:
                print(line)
            if problems:
                print(f'{len(problems)} drift issue(s). Edit boilerplate/harness-src and run build.py, '
                      'or run build.py --seed-from-targets after a merge that edited generated files.', file=sys.stderr)
                return 1
            print('harness-src: generated files match source')
            return 0
        if args.seed_from_targets:
            changed = seed(args.source, targets)
            print('\n'.join(changed) if changed else 'harness-src: source already matches targets')
            problems = drift(args.source, targets)
            if problems:
                print('\n'.join(problems), file=sys.stderr)
                return 1
            return 0
        written, orphans = build(args.source, targets, args.prune)
        print('\n'.join(written) if written else 'harness-src: targets already up to date')
        if orphans:
            print('Managed target files without a source (add a source or rerun with --prune):\n' + '\n'.join(orphans), file=sys.stderr)
            return 1
        return 0
    except (SourceError, OSError, UnicodeDecodeError) as exc:
        print('harness-src: ' + str(exc), file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
