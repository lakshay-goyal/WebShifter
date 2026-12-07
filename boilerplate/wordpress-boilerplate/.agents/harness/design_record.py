"""Merged design record, theme-baseline diff, concept directions and CLI stamping.

The design stage is approved against running client theme code, not paperwork:
`context/design/design-record.json` merges the former client-design,
quality-plan and build-readiness records, and its `signature`/`preview`
sections are computed by `cli.py stamp-design` from the actual theme files.
For one harness version the three legacy files are still read when the merged
record is absent, so existing clients keep validating. New design approvals
require the merged record. This module validates integrity and diffs; it never
certifies visual quality or invents human approval.
"""
from pathlib import Path
import datetime as dt
import hashlib
import json
import os
import re

RECORD = 'context/design/design-record.json'
LEGACY = {
    'design': 'context/design/client-design.json',
    'quality_plan': 'context/design/quality-plan.json',
    'readiness': 'context/design/build-readiness.json',
}
LEGACY_SCHEMAS = {'design': 'client-design', 'readiness': 'build-readiness'}
MISSING = {
    'design': 'client-design.json or design-record.json design section required',
    'quality_plan': 'quality-plan.json (or design-record.json quality_plan) required before design acceptance; see QUALITY.md',
    'readiness': 'build-readiness.json (or design-record.json readiness) required; derive it from intake, references and guidelines',
}
CONCEPT = 'context/design/concept.json'
APPROVAL = 'context/evidence/quality/design-approval.json'
BASELINE = '.agents/harness/baseline/theme-baseline.json'
VERSION = '.agents/harness/version.json'
COMPOSITION_ROLES = ('hero', 'card')
SIGNATURE_AXES = ('display_face', 'palette_roles', 'shape_language', 'motif', 'card_treatment', 'hero_scene', 'imagery_treatment')
MIN_AXIS_DIFFERENCES = 4
# Theme/storefront style roots per platform. `preview` paths are the design-preview
# route/patterns themselves; every other changed file under the roots is the
# client's signature layer. Preview-only edits never count as a client theme.
LAYERS = {
    'shopify': {
        'roots': ('apps/storefront/app/signature/', 'apps/storefront/app/components/', 'apps/storefront/app/design-preview/',
                  'apps/storefront/app/routes/design-preview.tsx', 'apps/storefront/app/tokens.css', 'apps/storefront/app/app.css',
                  'packages/design-tokens/tokens.json'),
        'preview': (r'^apps/storefront/app/routes/design-preview\.tsx$', r'^apps/storefront/app/design-preview/'),
        'route': '/design-preview',
    },
    'wordpress': {
        'roots': ('wordpress/themes/',),
        'preview': (r'^wordpress/themes/[^/]+/patterns/design-preview-[^/]+\.php$', r'^wordpress/themes/[^/]+/inc/design-preview\.php$',
                    r'^wordpress/themes/[^/]+/assets/design-preview[^/]*$'),
        'route': 'wp agency-theme design-preview',
    },
}
SKIP_DIRS = {'node_modules', '.git', 'dist', 'build', '.turbo', '.cache', '__pycache__', 'coverage', '.react-router'}
SHA = re.compile(r'^[0-9a-f]{64}$')


def digest(data): return hashlib.sha256(data).hexdigest()
def value_hash(value): return digest(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode())
def now(): return dt.datetime.now(dt.timezone.utc).isoformat()
def need(ok, message):
    if not ok: raise ValueError(message)
def text(value): return isinstance(value, str) and bool(value.strip())


def read(path):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result: raise ValueError('duplicate JSON key: ' + key)
            result[key] = value
        return result
    try: return json.loads(Path(path).read_text(), object_pairs_hook=unique)
    except (OSError, json.JSONDecodeError) as exc: raise ValueError(f'{path}: {exc}') from exc


def write(path, value):
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name('.' + path.name + '.tmp')
    temp.write_text(json.dumps(value, indent=2, sort_keys=True) + '\n'); os.replace(temp, path)


def safe(root, relative):
    need(isinstance(relative, str) and relative and not Path(relative).is_absolute() and '..' not in Path(relative).parts, 'design path must be repository relative: ' + str(relative))
    root = Path(root).resolve(); path = root / relative
    need(path.resolve().is_relative_to(root), 'design path escapes repository: ' + relative)
    return path


def platform(root):
    value = read(Path(root) / 'context/project.json').get('platform')
    need(value in LAYERS, 'unknown project platform for design layers')
    return value


# ---------------------------------------------------------------- record reader

def merged(root): return (Path(root) / RECORD).is_file()


def load_record(root):
    record = read(Path(root) / RECORD)
    need(isinstance(record, dict), 'design record must be an object')
    return record


def section(root, name, reader=None):
    """Return a legacy-shaped section. The merged record wins; legacy files are read for one version."""
    need(name in LEGACY, 'unknown design record section: ' + name)
    root = Path(root)
    if merged(root):
        record = load_record(root)
        value = record.get(name)
        need(isinstance(value, dict), MISSING[name])
        return {'schema_version': record.get('schema_version'), 'client_id': record.get('client_id'), **value}
    path = root / LEGACY[name]
    need(path.is_file(), MISSING[name])
    return (reader or read)(path)


def section_hash(root, name):
    """Subject hash for approvals/observations: canonical section value (merged) or legacy file bytes."""
    root = Path(root)
    if merged(root):
        value = load_record(root).get(name)
        need(isinstance(value, dict), MISSING[name])
        return value_hash(value)
    path = root / LEGACY[name]
    need(path.is_file(), MISSING[name])
    return digest(path.read_bytes())


def outputs(root):
    """Context-relative design record outputs (merged record or the deprecated three)."""
    if merged(root): return ['design/' + Path(RECORD).name]
    return ['design/' + Path(path).name for path in LEGACY.values()]


def validate_schema(root, schema_errors):
    if not merged(root): return []
    record = load_record(root)
    errors = schema_errors(record, 'design-record')
    if not errors:
        project = read(Path(root) / 'context/project.json')
        if record['client_id'] != project['client_id']: errors.append('design record client identity mismatch')
    return errors


def approval_subjects(root):
    """Extra subject hashes a human design approval must cover in merged mode."""
    if not merged(root): return []
    record = load_record(root)
    subjects = [value_hash(record['design'])]
    if isinstance(record.get('preview'), dict): subjects.append(value_hash(record['preview']))
    # The stamped signature layer is approved too: restamping a changed theme needs reapproval.
    if isinstance(record.get('signature'), dict): subjects.append(value_hash(record['signature']))
    return subjects


# -------------------------------------------------------------- theme baseline

def is_preview(relative, name):
    return any(re.search(pattern, relative) for pattern in LAYERS[name]['preview'])


def layer_files(root, name):
    root = Path(root).resolve(); files = {}
    for base in LAYERS[name]['roots']:
        target = root / base
        if target.is_file() and not target.is_symlink():
            files[base] = digest(target.read_bytes()); continue
        if not target.is_dir() or target.is_symlink(): continue
        for directory, dirs, names in os.walk(target, followlinks=False):
            dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith('.') and not (Path(directory) / d).is_symlink())
            for item in sorted(names):
                path = Path(directory) / item
                if item.startswith('.') or path.is_symlink() or not path.is_file(): continue
                files[path.relative_to(root).as_posix()] = digest(path.read_bytes())
    return dict(sorted(files.items()))


def baseline_path(root):
    local = Path(root) / BASELINE
    return local if local.is_file() else Path(__file__).with_name('baseline') / 'theme-baseline.json'


def version_path(baseline_file):
    """The harness version.json that pins a baseline: the one in the same .agents/harness folder."""
    return Path(baseline_file).parent.parent / 'version.json'


def baseline(root, name):
    path = baseline_path(root)
    need(path.is_file(), 'theme baseline manifest missing: ' + BASELINE + '; regenerate it in the boilerplate with cli.py theme-baseline --write')
    sha = digest(path.read_bytes())
    pinned = read(version_path(path)).get('theme_baseline_sha256') if version_path(path).is_file() else None
    need(pinned == sha, 'theme baseline does not match theme_baseline_sha256 pinned in ' + VERSION + '; a boilerplate maintainer regenerates both with cli.py theme-baseline --write (never edit the baseline by hand)')
    manifest = read(path)
    need(isinstance(manifest, dict) and manifest.get('schema_version') == 1 and manifest.get('platform') == name and isinstance(manifest.get('files'), dict), 'invalid theme baseline manifest for platform ' + name)
    need(all(isinstance(k, str) and isinstance(v, str) and SHA.match(v) for k, v in manifest['files'].items()), 'theme baseline manifest has invalid file hashes')
    return manifest, sha


def write_baseline(root, manifest):
    """Maintainers: write the baseline and pin its hash in version.json. Returns the pinned hash."""
    root = Path(root); target = root / BASELINE
    write(target, manifest)
    sha = digest(target.read_bytes()); version = root / VERSION
    data = json.loads(version.read_text()) if version.is_file() else {}
    data['theme_baseline_sha256'] = sha
    temp = version.with_name('.' + version.name + '.tmp'); version.parent.mkdir(parents=True, exist_ok=True)
    temp.write_text(json.dumps(data, indent=2) + '\n'); os.replace(temp, version)
    return sha


def baseline_manifest(root, name):
    return {'schema_version': 1, 'platform': name, 'roots': list(LAYERS[name]['roots']),
            'note': 'Boilerplate theme/storefront style files. Client design approval requires a signature-layer change against this manifest. Regenerate in the boilerplate with: python3 .agents/harness/cli.py theme-baseline --write',
            'files': layer_files(root, name)}


def theme_diff(root, name):
    manifest, sha = baseline(root, name)
    before = manifest['files']; after = layer_files(root, name); changed = []
    for path in sorted(set(before) | set(after)):
        if before.get(path) == after.get(path): continue
        change = 'added' if path not in before else 'removed' if path not in after else 'modified'
        row = {'path': path, 'change': change, 'layer': 'preview' if is_preview(path, name) else 'signature'}
        if path in after: row['sha256'] = after[path]
        changed.append(row)
    return {'baseline_sha256': sha, 'changed': changed}


def signature_changes(changed):
    return [row for row in changed if row['layer'] == 'signature' and row['change'] in {'added', 'modified'}]


def preview_files(root, name):
    return [{'path': path, 'sha256': sha} for path, sha in layer_files(root, name).items() if is_preview(path, name)]


# ---------------------------------------------------------------------- concept

def _norm(value):
    if isinstance(value, str): return ' '.join(value.split()).casefold()
    if isinstance(value, dict): return {k: _norm(v) for k, v in sorted(value.items())}
    if isinstance(value, list): return [_norm(v) for v in value]
    return value


def axis_differences(left, right):
    return [axis for axis in SIGNATURE_AXES if _norm(left.get(axis)) != _norm(right.get(axis))]


def concept_subject(concept):
    """What the owner approves: the directions (without archive flags) and the picked id."""
    directions = [{k: v for k, v in d.items() if k != 'archived'} if isinstance(d, dict) else d for d in concept.get('directions') or []]
    return value_hash({'directions': directions, 'selected': (concept.get('selection') or {}).get('direction_id')})


def _theme_file(root, name, ref, label, check):
    """Resolve a concept file reference inside the client theme; with `check`, it must exist and match its hash."""
    path = safe(root, ref['path'])
    need(any(ref['path'] == base or ref['path'].startswith(base) for base in LAYERS[name]['roots']), 'concept ' + label + ' outside the client theme/storefront: ' + ref['path'])
    if check:
        need(path.is_file(), 'concept ' + label + ' missing (directions must be real theme code): ' + ref['path'])
        need(digest(path.read_bytes()) == ref['sha256'], 'concept ' + label + ' hash does not match the file on disk; rerun stamp-design before the owner reviews: ' + ref['path'])
    return path


def validate_concept(root, schema_errors, approval, require_selection=True):
    """Three real, switchable preview directions that differ on >=4 signature axes, plus a human pick.

    Each direction has its own preview-layer files and its own hero and card composition sources,
    so a direction is more than token overrides on shared components. Until the pick is approved,
    every file must exist and match its recorded hash. After approval the losing directions may be
    archived (`archived: true`, hashes kept) or deleted; the selected direction's files must stay.
    """
    root = Path(root); name = platform(root)
    need((root / CONCEPT).is_file(), 'concept directions required: run ecom-concept and write ' + CONCEPT)
    concept = read(root / CONCEPT)
    errors = schema_errors(concept, 'concept')
    need(not errors, '; '.join(errors))
    need(concept['client_id'] == read(root / 'context/project.json')['client_id'], 'concept client identity mismatch')
    directions = concept['directions']
    ids = [d['id'] for d in directions]
    need(len(directions) == 3 and len(set(ids)) == 3, 'concept needs exactly three distinct directions')
    for index, left in enumerate(directions):
        for right in directions[index + 1:]:
            differs = axis_differences(left['signature'], right['signature'])
            need(len(differs) >= MIN_AXIS_DIFFERENCES, f"directions {left['id']} and {right['id']} differ on only {len(differs)} signature axes; need {MIN_AXIS_DIFFERENCES} of {', '.join(SIGNATURE_AXES)}")
    selection = concept.get('selection')
    picked = selection.get('direction_id') if isinstance(selection, dict) else None
    approved = isinstance(selection, dict) and isinstance(selection.get('approval'), dict)
    owners = {}
    for direction in directions:
        preview = direction['preview']; ident = direction['id']
        archived = direction.get('archived') is True
        need(not archived or (approved and ident != picked), 'only a losing direction can be archived, and only after the pick is approved: ' + ident)
        check = not (approved and ident != picked)
        for page in ['home', 'pdp']:
            need('design-preview' in preview[page], 'concept ' + page + ' preview must be a design-preview route/pattern variant: ' + ident)
        roles = [c['role'] for c in preview['compositions']]
        need(set(COMPOSITION_ROLES) <= set(roles), 'concept direction ' + ident + ' must name its own hero and card composition source files (preview.compositions)')
        for ref in preview['files']:
            need(is_preview(ref['path'], name), 'concept preview file is not a design-preview route/pattern file: ' + ref['path'])
            _theme_file(root, name, ref, 'preview file', check and not archived)
        for ref in preview['compositions']:
            _theme_file(root, name, ref, ref['role'] + ' composition', check and not archived)
        for ref in preview['files'] + preview['compositions']:
            other = owners.setdefault(ref['path'], ident)
            need(other == ident, f"concept directions {other} and {ident} share {ref['path']}; each direction needs its own preview and composition files")
    if not require_selection: return concept
    need(isinstance(selection, dict) and selection.get('direction_id') in ids, 'concept selection required: the owner must pick one of the three directions')
    need(isinstance(selection.get('approval'), dict), 'concept selection needs a dated human approval record')
    approval(root, selection['approval'], [concept_subject(concept)])
    return concept


# ------------------------------------------------------------- signature gate

def validate_signature(root, schema_errors, approval, approval_time=True):
    """Design approval happens against running client theme code.

    At approval time the stamped theme diff and preview hashes must be current,
    the signature layer must differ from the boilerplate baseline, signature
    component sources must exist (no planned sources), the concept pick must be
    human-approved and the design approval must name the preview files/hashes.
    Later stages keep the record/approval integrity but allow the theme to evolve.
    Legacy (three-file) clients are only read; they cannot obtain new approvals.
    """
    root = Path(root); name = platform(root)
    if not merged(root):
        need(not approval_time, 'design approval needs ' + RECORD + ' with a stamped signature layer and preview; build the signature layer + preview in theme code, then run cli.py stamp-design --migrate')
        return {'mode': 'legacy', 'note': 'Deprecated three-file design records are read for one version; migrate with stamp-design --migrate.'}
    errors = validate_schema(root, schema_errors)
    need(not errors, '; '.join(errors))
    record = load_record(root)
    for key in ['signature', 'preview', 'stamp']:
        need(isinstance(record.get(key), dict), 'design record ' + key + ' section missing; run cli.py stamp-design')
    signature = record['signature']; preview = record['preview']
    _, baseline_sha = baseline(root, name)
    need(signature['baseline_sha256'] == baseline_sha, 'theme baseline changed since stamp-design; rerun stamp-design')
    need(signature_changes(signature['changed']), 'client theme/signature layer is identical to the boilerplate baseline; build the signature layer in theme code before approval')
    need(preview['files'], 'design preview files missing; render the preview route/patterns in the client theme')
    for ref in preview['files']:
        need(is_preview(ref['path'], name), 'preview file is not a design-preview route/pattern: ' + ref['path'])
        need(safe(root, ref['path']).is_file(), 'preview file missing: ' + ref['path'])
    if approval_time:
        current = theme_diff(root, name)
        need(current['changed'] == signature['changed'], 'signature layer changed since stamp-design; rerun stamp-design and reapprove')
        need(preview_files(root, name) == preview['files'], 'preview files changed since stamp-design; rerun stamp-design and reapprove')
    changed_paths = {row['path'] for row in signature_changes(signature['changed'])}
    components = [c for c in record['design']['components'] if c.get('region') == 'signature' or c.get('signature') is True]
    need(components, 'design record needs at least one component with region "signature" (hero scene, card treatment, motif ...)')
    for component in components:
        need(safe(root, component['source']).is_file(), 'signature component source must exist at approval (planned sources are not allowed for signature regions): ' + component['source'])
    need(any(c['source'] in changed_paths for c in components), 'no signature component source is client theme code changed against the boilerplate baseline')
    concept = validate_concept(root, schema_errors, approval)
    concept_id = record['design']['direction'].get('concept_id')
    need(concept_id == concept['selection']['direction_id'], 'design direction concept_id must match the approved concept selection')
    if approval_time:
        path = root / APPROVAL
        need(path.is_file(), 'human design approval required for a passed design checkpoint')
        granted = read(path)
        need(granted.get('preview') == {'route': preview['route'], 'files': preview['files']}, 'design approval must reference the stamped preview route/pattern files and their content hashes')
    return {'mode': 'merged', 'signature_changes': len(changed_paths), 'preview_files': len(preview['files'])}


# ------------------------------------------------------------------ stamping

def _refresh_refs(root, value, pointer, refreshed):
    if isinstance(value, dict):
        if set(value) >= {'path', 'sha256'} and isinstance(value.get('path'), str):
            try: path = safe(root, value['path'])
            except ValueError: path = None
            if path is not None and path.is_file():
                sha = digest(path.read_bytes())
                if value['sha256'] != sha: value['sha256'] = sha; refreshed.append(pointer)
        for key, item in value.items():
            if key != 'approval': _refresh_refs(root, item, pointer + '/' + key, refreshed)
    elif isinstance(value, list):
        for index, item in enumerate(value): _refresh_refs(root, item, pointer + '/' + str(index), refreshed)


def migrate(root):
    """Build the merged record from the three legacy files and park them under context/design/migrated/."""
    root = Path(root)
    need(not merged(root), 'design record already exists')
    parts = {}
    for name, relative in LEGACY.items():
        path = root / relative
        need(path.is_file(), 'cannot migrate: ' + relative + ' missing')
        value = read(path)
        parts[name] = {k: v for k, v in value.items() if k not in {'schema_version', 'client_id'}}
    project = read(root / 'context/project.json')
    record = {'schema_version': 1, 'client_id': project['client_id'], **parts}
    write(root / RECORD, record)
    for relative in LEGACY.values():
        source = root / relative; target = root / 'context/design/migrated' / source.name
        target.parent.mkdir(parents=True, exist_ok=True); os.replace(source, target)
    return record


def _stale_refs(root, value, pointer, stale):
    """Report (never rewrite) source references whose file hash changed."""
    probe = json.loads(json.dumps(value)); _refresh_refs(root, probe, pointer, stale)


def stamp(root, migrate_legacy=False, dry_run=False, refresh_readiness=False):
    """Compute hashes, file lists and freshness the agent would otherwise hand-author.

    Quality-plan references are refreshed. Readiness source hashes record what the readiness
    review read, so stale ones are only reported unless `refresh_readiness` is set.
    """
    root = Path(root); name = platform(root); notes = []
    if not merged(root) and not migrate_legacy and (root / CONCEPT).is_file():
        # Concept stage: the owner signs the pick before ecom-design writes the design record,
        # so stamp the concept alone and print its approval subject.
        refreshed = []
        notes.append(RECORD + ' not written yet (ecom-design writes it): stamped the concept only, no design approval template')
        _refresh_concept(root, dry_run, refreshed, notes)
        return {'outcome': 'concept_only' if not dry_run else 'dry_run', 'record': None, 'refreshed': refreshed,
                'notes': notes, **_concept_approval(root)}
    if not merged(root):
        need(migrate_legacy, RECORD + ' missing; copy templates/design-record.example.json or run stamp-design --migrate to merge the legacy records')
        if dry_run:
            parts = {k: {x: y for x, y in section(root, k).items() if x not in {'schema_version', 'client_id'}} for k in LEGACY}
            record = {'schema_version': 1, 'client_id': read(root / 'context/project.json')['client_id'], **parts}
        else:
            record = migrate(root); notes.append('merged legacy records; originals moved to context/design/migrated/')
    else: record = load_record(root)
    refreshed = []
    if isinstance(record.get('quality_plan'), dict): _refresh_refs(root, record['quality_plan'], '/quality_plan', refreshed)
    if isinstance(record.get('readiness'), dict):
        if refresh_readiness: _refresh_refs(root, record['readiness'], '/readiness', refreshed)
        else:
            stale = []; _stale_refs(root, record['readiness'], '/readiness', stale)
            if stale: notes.append('readiness sources changed since the readiness review (' + ', '.join(stale) + '); re-review them, then rerun stamp-design --refresh-readiness')
    diff = theme_diff(root, name)
    record['signature'] = diff
    record['preview'] = {'route': LAYERS[name]['route'], 'files': preview_files(root, name)}
    record['stamp'] = {'recorded_at': now(), 'command': 'python3 .agents/harness/cli.py stamp-design', 'refreshed': refreshed}
    if not signature_changes(diff['changed']): notes.append('signature layer is identical to the boilerplate: design approval will be refused')
    if not record['preview']['files']: notes.append('no design-preview files found: design approval will be refused')
    _refresh_concept(root, dry_run, refreshed, notes)
    if not dry_run: write(root / RECORD, record)
    project = read(root / 'context/project.json')
    plan_subject = value_hash(record['quality_plan']) if isinstance(record.get('quality_plan'), dict) else None
    template = {'client_id': project['client_id'],
                'subject_hashes': [x for x in [plan_subject, value_hash(record['design']), value_hash(record['preview']), value_hash(record['signature'])] if x],
                'preview': {'route': record['preview']['route'], 'files': record['preview']['files']},
                'command': 'python3 .agents/harness/cli.py approve --design --reviewer <principal> --key <ssh signing key>',
                'note': 'STOP: the human owner reviews the running preview and runs the command above with their own SSH key (pinned in .agents/harness/approvers.allowed_signers). It writes ' + APPROVAL + ' and its .sig. The agent never writes or edits approval records.'}
    result = {'outcome': 'stamped' if not dry_run else 'dry_run', 'record': RECORD, 'refreshed': refreshed,
              'signature_changes': [row['path'] for row in signature_changes(diff['changed'])],
              'preview_files': [row['path'] for row in record['preview']['files']], 'notes': notes, 'approval_template': template,
              # ecom-assets binds context/media/asset-brief.json direction.source {path, section: design, sha256} to this.
              'design_section_sha256': value_hash(record['design'])}
    result.update(_concept_approval(root))
    return result


def _refresh_concept(root, dry_run, refreshed, notes):
    """Until the pick is approved, rewrite stale concept preview hashes (not on a dry run)."""
    concept_path = root / CONCEPT
    if not concept_path.is_file(): return
    concept = read(concept_path)
    approved = isinstance(concept.get('selection'), dict) and isinstance(concept['selection'].get('approval'), dict)
    if approved:
        notes.append('concept selection already approved; concept hashes left unchanged'); return
    before = []
    for direction in concept.get('directions', []):
        _refresh_refs(root, direction.get('preview', {}), '/directions/' + str(direction.get('id')), before)
    if before and not dry_run: write(concept_path, concept)
    refreshed += ['concept' + pointer for pointer in before]


def _concept_approval(root):
    """The concept approval subject and command, computed from concept.json as it is on disk."""
    concept_path = root / CONCEPT
    if not concept_path.is_file(): return {}
    subject = concept_subject(read(concept_path))
    return {'concept_approval_subject': subject,
            'concept_approval_command': ('python3 .agents/harness/cli.py approve --reviewer <principal> --key <ssh signing key> --subject-hash '
                                         + subject + ' --out context/evidence/concept-approval.json')}
