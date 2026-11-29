import shutil
from pathlib import Path

import pytest

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.technical_seo_checks.speed_fix_planner import plan_speed_fixes

CLIENT = Path(__file__).parent / 'fixtures' / 'hydrogen_client'
APP = 'apps/storefront/app'


@pytest.fixture
def client(tmp_path):
    root = tmp_path / 'client'
    shutil.copytree(CLIENT, root)
    return root


def lab(snippet, discovery=None, culprits=()):
    return {'status': 'success', 'lcp_element': {'selector': 'img', 'snippet': snippet},
            'lcp_discovery': discovery or {}, 'layout_shift_culprits': list(culprits), 'opportunities': []}


def rules(out):
    return [c['evidence']['rule'] for c in out['changes']]


def test_client_files_only_get_the_preconnect(client):
    card = '<img class="ca-card-img ca-multiply" src="https://cdn.shopify.com/x.jpg" width="400" height="400">'
    pages = [{'id': 'p1', 'url': '/products/a', 'performance': {
        'mobile': lab(card, {'eagerly_loaded': True, 'priority_hinted': True}, [{'snippet': card}])}}]
    out = plan_speed_fixes(client, pages)
    assert rules(out) == ['preconnect_image_cdn', 'lhci_seo_category', 'lhci_seo_category']
    change = out['changes'][0]
    assert change['op'] == 'insert_node' and change['code']['file'] == f'{APP}/root.tsx'
    assert 'rel: "preconnect", href: "https://cdn.shopify.com"' in change['code']['new_snippet']
    assert all(not validate_change(c) for c in out['changes'])


def test_preconnect_already_present_gives_nothing(client):
    root = client / APP / 'root.tsx'
    root.write_text(root.read_text().replace('() => [\n', '() => [\n  { rel: "preconnect", href: "https://cdn.shopify.com" },\n', 1))
    assert 'preconnect_image_cdn' not in rules(plan_speed_fixes(client, []))


def test_fonts_with_swap_give_nothing(client):
    out = plan_speed_fixes(client, [])
    assert 'font_display' not in rules(out) + [f['rule'] for f in out['findings']]


def test_unsized_lcp_culprit_gets_set_attr(client):
    (client / APP / 'components' / 'Hero.tsx').write_text(
        'export function Hero({ image }) {\n  return <img className="hero-shot cover" src={image.url} alt="" />;\n}\n')
    snippet = '<img class="hero-shot cover" src="https://cdn.shopify.com/h.jpg">'
    pages = [{'id': 'home', 'url': '/', 'performance': {'mobile': lab(snippet, {'eagerly_loaded': True,
                                                                             'priority_hinted': False},
                                                                   [{'snippet': snippet}])}}]
    out = plan_speed_fixes(client, pages)
    by_rule = {c['evidence']['rule']: c for c in out['changes']}
    size = by_rule['unsized_media']
    assert size['op'] == 'set_attr' and size['code']['old_snippet'].startswith('<img className="hero-shot')
    assert 'width={image.width ?? undefined}' in size['code']['new_snippet']
    assert 'fetchPriority="high"' in by_rule['lcp_priority']['code']['new_snippet']
    assert all(not validate_change(c) for c in out['changes'])


def test_css_font_face_without_display(client):
    (client / APP / 'fonts.css').write_text('@font-face {\n  font-family: X;\n  src: url(x.woff2);\n}\n')
    out = plan_speed_fixes(client, [])
    [change] = [c for c in out['changes'] if c['evidence']['rule'] == 'font_display']
    assert 'font-display: swap;' in change['code']['new_snippet']


def test_route_budget_findings_respect_report_only(client):
    bundles = {'budget_bytes': 174080, 'routes': [
        {'id': 'routes/design-system', 'status': 'fail', 'gzip_bytes': 260000, 'report_only': True},
        {'id': 'routes/product', 'status': 'fail', 'gzip_bytes': 201000, 'report_only': False}]}
    found = [f for f in plan_speed_fixes(client, [], bundles)['findings'] if f['rule'] == 'route_js_budget']
    assert [f['report_only'] for f in found] == [True, False]


def test_wordpress_rules(tmp_path):
    root = tmp_path / 'wp'
    theme = root / 'wordpress/themes/agency-block-theme'
    (theme / 'inc').mkdir(parents=True)
    (theme / 'theme.json').write_text('{}')
    (root / 'modules/performance').mkdir(parents=True)
    (root / 'modules/seo').mkdir(parents=True)
    (root / 'modules/seo/seo.php').write_text('<?php')
    (root / 'agency.config.json').write_text('{"settings": {"performance": {"add_preconnect": [], '
                                             '"disable_woocommerce_blocks_css": false}}}')
    (root / 'modules/performance/performance.php').write_text(
        '<?php\nclass P {\n    public function dequeueWooBlockStyles(): void\n    {\n'
        '        if (is_admin() || $this->isCommercePrivatePage()) { return; }\n    }\n}\n')
    (theme / 'inc/storefront.php').write_text(
        "<?php\nadd_action('wp_enqueue_scripts', static function (): void {\n"
        "    wp_enqueue_script('agency-product', get_theme_file_uri('/assets/product.js'), ['wc-single-product'], '1', true);\n"
        "});\n")
    out = plan_speed_fixes(root, [])
    assert sorted(rules(out)) == ['wp_block_css', 'wp_defer_product_js', 'wp_lcp_gallery']
    defer = next(c for c in out['changes'] if c['evidence']['rule'] == 'wp_defer_product_js')
    assert "'strategy' => 'defer'" in defer['code']['new_snippet']
    assert all(not validate_change(c) for c in out['changes'])
