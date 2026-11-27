"""Reference teardown fixtures built from the shipped template, so the template stays valid."""
import copy
import json
from pathlib import Path

TEMPLATE = Path(__file__).resolve().parents[1] / 'templates/reference-observations.example.json'


def example_teardown():
    return copy.deepcopy(json.loads(TEMPLATE.read_text())['images'][0]['teardown'])


def image_entry(relative, sha256):
    return {'path': relative, 'sha256': sha256, 'teardown': example_teardown(),
            'intended_use': 'Synthetic fixture: carry the listed moves over with client assets',
            'rights_status': 'reference_only',
            'provenance': 'Synthetic fixture provenance; replace with actual source and permission facts'}


def page_entries(research):
    """One teardown per storefront screenshot (more than required; extras are allowed)."""
    pages = []
    for entry in research['references']:
        if entry['status'] != 'inspected':
            continue
        for page in entry['pages']:
            if page.get('screenshot'):
                pages.append({'reference_id': entry['id'], 'page_type': page['page_type'],
                    'viewport': page['viewport'], 'evidence': dict(page['screenshot']),
                    'teardown': example_teardown()})
    return pages


def slot_entries(crawled):
    """One teardown per required slot of crawled_pages() output (first screenshot per slot)."""
    pages, seen = [], set()
    for path, page in sorted(crawled.items()):
        if page.get('slot') and page['slot'] not in seen:
            seen.add(page['slot'])
            pages.append({'reference_id': page['reference_id'], 'page_type': page['page_type'],
                'viewport': page['viewport'], 'evidence': dict(page['screenshot']), 'teardown': example_teardown()})
    return pages


def manifest(images=(), pages=()):
    return {'schema_version': 2, 'images': list(images), 'pages': list(pages)}
