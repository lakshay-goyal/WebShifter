"""Synthetic signature-layer/preview/concept fixture. Never a real client theme, concept or human approval."""
import json
from pathlib import Path

PATHS = {
    'shopify': {'signature': 'apps/storefront/app/signature/hero-scene.tsx', 'preview': 'apps/storefront/app/routes/design-preview.tsx',
                'direction': 'apps/storefront/app/design-preview/{id}.tsx', 'hero': 'apps/storefront/app/design-preview/{id}/hero.tsx', 'card': 'apps/storefront/app/design-preview/{id}/card.tsx',
                'home': '/design-preview?direction={id}&page=home', 'pdp': '/design-preview?direction={id}&page=pdp'},
    'wordpress': {'signature': 'wordpress/themes/client-theme/parts/signature-hero.html', 'preview': 'wordpress/themes/client-theme/patterns/design-preview-home.php',
                  'direction': 'wordpress/themes/client-theme/patterns/design-preview-{id}.php', 'hero': 'wordpress/themes/client-theme/patterns/design-preview-{id}-hero.php', 'card': 'wordpress/themes/client-theme/patterns/design-preview-{id}-card.php',
                  'home': 'agency-block-theme/design-preview-home?design-direction={id}', 'pdp': 'agency-block-theme/design-preview-pdp?design-direction={id}'},
}
AXES = {
    'a': {'display_face': 'Synthetic condensed grotesk', 'palette_roles': {'canvas': 'bone', 'ink': 'graphite', 'action': 'signal orange'},
          'shape_language': 'Hard 90-degree cuts', 'motif': 'Measured grid ticks', 'card_treatment': 'Borderless floating cutouts',
          'hero_scene': 'Product on a raked plinth', 'imagery_treatment': 'High-key studio cutouts'},
    'b': {'display_face': 'Synthetic high-contrast serif', 'palette_roles': {'canvas': 'oat', 'ink': 'walnut', 'action': 'moss'},
          'shape_language': 'Soft pill radii', 'motif': 'Woven texture band', 'card_treatment': 'Framed paper cards',
          'hero_scene': 'Lifestyle room set', 'imagery_treatment': 'Warm natural light'},
    'c': {'display_face': 'Synthetic rounded geometric', 'palette_roles': {'canvas': 'midnight', 'ink': 'chalk', 'action': 'acid lime'},
          'shape_language': 'Organic blobs', 'motif': 'Orbit lines', 'card_treatment': 'Tilted stacked tiles',
          'hero_scene': 'Exploded component diagram', 'imagery_treatment': 'Duotone night photography'},
}


def ensure_baseline(root, h):
    """Cross-platform fixtures in the other boilerplate's harness diff against an empty synthetic baseline."""
    dr = h.design_record_module(); name = h.read_json(Path(root)/'context/project.json')['platform']
    if h.read_json(dr.baseline_path(root))['platform'] != name:
        # write_baseline also pins the synthetic baseline in the temp repo's version.json.
        dr.write_baseline(root, {'schema_version': 1, 'platform': name, 'roots': list(dr.LAYERS[name]['roots']), 'note': 'synthetic', 'files': {}})


def seed_design_signature(root, h, selected='a'):
    """Write signature + preview theme files, three concept directions with a pick, stamp the record and approve it."""
    root = Path(root); dr = h.design_record_module()
    project = h.read_json(root/'context/project.json'); paths = PATHS[project['platform']]
    ensure_baseline(root, h)
    for key, body in [('signature', 'synthetic client signature scene; not a real design'), ('preview', 'synthetic design-preview route; not a real design')]:
        target = root/paths[key]; target.parent.mkdir(parents=True, exist_ok=True); target.write_text(body)
    if not dr.merged(root): dr.migrate(root)
    record = dr.load_record(root)
    record['design']['direction']['concept_id'] = selected
    record['design']['components'].append({'id': 'signature-hero-fixture', 'region': 'signature', 'source': paths['signature'], 'approach': 'custom', 'parameters': {'scene': 'synthetic'},
                                           'token_bindings': {}, 'rationale': 'Synthetic signature region fixture', 'signature': True})
    h.atomic_json(root/dr.RECORD, record)
    def ref(relative, body):
        target = root/relative; target.parent.mkdir(parents=True, exist_ok=True); target.write_text(body)
        return {'path': relative, 'sha256': h.digest(target.read_bytes())}
    concept = {'schema_version': 1, 'client_id': project['client_id'], 'directions': [
        {'id': ident, 'name': 'Synthetic direction ' + ident, 'rationale': 'Synthetic fixture direction',
         'signature': axes, 'preview': {'home': paths['home'].format(id=ident), 'pdp': paths['pdp'].format(id=ident),
                                        'files': [ref(paths['direction'].format(id=ident), 'synthetic preview variant ' + ident)],
                                        'compositions': [{'role': role, **ref(paths[role].format(id=ident), 'synthetic ' + role + ' composition ' + ident)} for role in ('hero', 'card')]}}
        for ident, axes in AXES.items()]}
    concept['selection'] = {'direction_id': selected, 'rationale': 'Synthetic pick', 'approval': {'path': 'context/evidence/concept-approval.json', 'sha256': '0' * 64}}
    from tests.quality_fixture import approve
    approve(h, root, [dr.concept_subject(concept)], 'context/evidence/concept-approval.json')
    approval = root/'context/evidence/concept-approval.json'
    concept['selection']['approval']['sha256'] = h.digest(approval.read_bytes())
    h.atomic_json(root/dr.CONCEPT, concept)
    approve_design(root, h)
    return concept


def approve_design(root, h):
    """Restamp and write the synthetic human design approval from the stamp-design template."""
    dr = h.design_record_module()
    from tests.quality_fixture import approve, use_test_keys
    use_test_keys()
    template = dr.stamp(root)['approval_template']
    approve(h, root, template['subject_hashes'], dr.APPROVAL, {'preview': template['preview']} if 'preview' in template else None)
    return template
