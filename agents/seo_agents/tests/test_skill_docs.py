"""SKILL.md vs profile drift (docs/seo-agents-analysis.html §8).

Every backticked token in `shared/config/signal_profiles/skills/<name>/SKILL.md` must appear in `profiles/<name>.json`
(signal ids, regexes, examples) or be listed in COVERED_BY_PYTHON for that skill. Allowlisted output keys
(snake_case identifiers) must also appear in the skill's Python modules, so a documented field cannot
silently disappear from the code.
"""

import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).parents[1] / 'src' / 'seo_agents' / 'shared' / 'config' / 'signal_profiles'
PY_ROOT = Path(__file__).parents[1] / 'src' / 'seo_agents' / 'codebase_exploration'
TOKEN = re.compile(r'`([^`\n]+)`')
IGNORED_PREFIXES = ('profiles/', 'tests/', 'agents/', 'seo_signal_collectors/')
IGNORED = {'COVERED_BY_PYTHON'}

PYTHON = {
    'ai-search-readiness': ['seo_signal_collectors/technical_seo_signals/ai_search_readiness_collector.py', 'seo_signal_collectors/technical_seo_signals/sitemap_robots_collector.py',
                            'source_code_analysis/page_content/robots_sitemap_parsing.py'],
    'brand-entity-signals': ['seo_signal_collectors/off_page_seo_signals/brand_entity_signals_collector.py'],
    'canonicals-redirects': ['seo_signal_collectors/technical_seo_signals/canonicals_redirects_collector.py', 'source_code_analysis/repository_snapshot/hosting_config_parsing.py'],
    'client-diagnostics': ['seo_signal_collectors/technical_seo_signals/rendering_strategy_collector.py'],
    'code-exploration': ['seo_signal_collectors/site_inventory_signals/project_profile_collector.py', 'source_code_analysis/repository_snapshot/project_profile.py'],
    'content': ['source_code_analysis/page_content/page_inventory.py'],
    'hreflang-i18n': ['seo_signal_collectors/technical_seo_signals/hreflang_i18n_collector.py'],
    'https-security-headers': ['seo_signal_collectors/technical_seo_signals/https_security_headers_collector.py'],
    'keywords': ['source_code_analysis/page_content/keyword_extraction.py', 'source_code_analysis/repository_snapshot/source_index.py'],
    'local-business-presence': ['seo_signal_collectors/off_page_seo_signals/local_business_presence_collector.py'],
    'metadata': ['source_code_analysis/page_content/page_inventory.py'],
    'mobile-parity': ['seo_signal_collectors/technical_seo_signals/mobile_parity_collector.py'],
    'performance-assets': ['seo_signal_collectors/technical_seo_signals/performance_assets_collector.py'],
    'rendering-strategy': ['seo_signal_collectors/technical_seo_signals/rendering_strategy_collector.py'],
    'routes': ['source_code_analysis/route_discovery/signal_profile_route_discovery.py'] + [
        'source_code_analysis/route_discovery/route_declaration_parsers/' + name for name in (
            'route_path_joining.py', 'jsx_route_parser.py', 'route_object_tree_parser.py', 'django_include_graph_parser.py',
            'rails_route_dsl_parser.py', 'next_config_parser.py')] + [
        'source_code_analysis/route_discovery/framework_route_adapters/' + name for name in (
            'framework_route_adapter_factory.py', 'route_rows_and_file_routing.py', 'source_bracket_matching.py', 'page_front_matter.py',
            'file_system_router_adapters.py', 'static_site_generator_adapters.py', 'cms_theme_adapters.py',
            'server_framework_adapters.py', 'route_constant_resolution.py', 'declared_spa_router_adapters.py',
            'router_less_spa_route_seeds.py', 'dynamic_route_instances.py')],
    'shareability-link-assets': [],
    'sitemap-robots': ['seo_signal_collectors/technical_seo_signals/sitemap_robots_collector.py', 'source_code_analysis/page_content/robots_sitemap_parsing.py'],
    'structured-data': ['seo_signal_collectors/on_page_seo_signals/structured_data_collector.py'],
}

COVERED_BY_PYTHON = {
    'ai-search-readiness': {'ai_crawler_policy', 'robots.txt', 'structure_by_file'},
    'brand-entity-signals': {'profiles_missing_from_same_as'},
    'canonicals-redirects': {
        '<link rel="canonical">', 'alternates.canonical', 'value_origin: expression',
        '{from, to, status, kind: redirect|rewrite, file, line}', 'redirect_rules', 'netlify.toml', 'vercel.json',
        'firebase.json', 'staticwebapp.config.json', '[R]', 'return 301', 'next.config', 'rewrites()', 'routeRules',
        'redirects:', 'createRedirect', 'aliases', 'redirect_from', 'soft_404_risks', '/(.*)', '/index.html', 'error.vue'},
    'client-diagnostics': {'#/', 'client_hazards_by_file'},
    'code-exploration': {'{host, redirects, rewrites, headers}', 'netlify.toml', 'firebase.json', 'staticwebapp.config.json'},
    'content': {'<h6>', '<a href>', '<Link to|href>', '<NuxtLink>', '<RouterLink>', '<img>', '<Image>', '<picture>/<source>',
                '<video>', '<iframe>', '{expressions}'},
    'hreflang-i18n': {'html_lang', 'lang={expr}', 'value_origin: expression', '<Html lang>', '_document', 'i18n_config',
                      '{locales, default, strategy}', 'next.config', 'defineRouting'},
    'https-security-headers': {'<meta http-equiv>'},
    'keywords': {'docs/', 'file:line', 'by_file', '<meta name="keywords">', 'tags'},
    'local-business-presence': {'status: not-applicable'},
    'metadata': {'<meta name|property>', '<link rel>', '<html lang>', "@section('title')", 'content_for :title', 'title:',
                 'description:'},
    'mobile-parity': set(),
    'performance-assets': {"import('x')", 'large_assets', 'legacy_format_assets', 'heavy_client_dependencies'},
    'rendering-strategy': {"output: 'export'", 'route_modes', '{mode, source_chain}', 'csr_only', 'config_mode'},
    'routes': {'is_dynamic', '[...slug]', 'layout/theme.liquid', 'templates/product.json', 'page.<variant>', 'customers/login',
               'functions.php', 'theme.json', 'page-{slug}', 'single-{cpt}', 'archive-{cpt}', '_index', '(group)', '@slot',
               '[param]', ':param', '$param', '{param}', 'blog.$slug', '/blog/:slug', '<Route>', '{ path, children: [...] }',
               'include()', 'namespace', 'scope', 'Route::get', 'basePath', 'i18n.locales', 'next.config.*', 'file_route',
               'locale_variants'},
    'shareability-link-assets': {'opengraph-image.*', 'twitter-image.*'},
    'sitemap-robots': {'sitemap*.xml', 'generated: template', 'lastmod', 'express.static({index: false})'},
    'structured-data': {'dangerouslySetInnerHTML={{__html: JSON.stringify(obj)}}', 'set:html', 'next-seo', 'define*()', '| json',
                        '@graph', 'schema_types', 'nested_schema_types'},
}


class SkillDocDriftTests(unittest.TestCase):
    def docs(self):
        return {p.parent.name: p.read_text() for p in sorted((ROOT / 'skills').glob('*/SKILL.md'))}

    def test_every_documented_token_is_in_profile_or_python(self):
        failures = []
        for name, text in self.docs().items():
            profile = (ROOT / 'profiles' / (name + '.json')).read_text()
            allowed = COVERED_BY_PYTHON.get(name, set())
            for token in dict.fromkeys(TOKEN.findall(text)):
                if token in IGNORED or token.startswith(IGNORED_PREFIXES):
                    continue
                if token in profile or json.dumps(token)[1:-1] in profile or token in allowed:
                    continue
                failures.append(f'{name}: `{token}` is neither in profiles/{name}.json nor in COVERED_BY_PYTHON')
        self.assertEqual(failures, [])

    def test_allowlisted_output_keys_exist_in_python(self):
        failures = []
        for name, tokens in COVERED_BY_PYTHON.items():
            source = ''.join((PY_ROOT / path).read_text() for path in PYTHON[name] if (PY_ROOT / path).exists())
            for token in tokens:
                if re.fullmatch(r'[a-z][a-z0-9]*(?:_[a-z0-9]+)+', token) and token not in source:
                    failures.append(f'{name}: documented key `{token}` not found in {PYTHON[name]}')
        self.assertEqual(failures, [])

    def test_allowlist_has_no_stale_entries(self):
        docs = self.docs()
        stale = [f'{name}: {token}' for name, tokens in COVERED_BY_PYTHON.items() for token in tokens
                 if '`' + token + '`' not in docs.get(name, '')]
        self.assertEqual(stale, [])

    def test_every_skill_doc_has_a_profile(self):
        for name in self.docs():
            self.assertTrue((ROOT / 'profiles' / (name + '.json')).exists(), name)



# ---------------------------------------------------------------- seo-audit / seo-fix runner skills (spec E1-E3)
PACKAGE = Path(__file__).parents[1]
AGENCY = PACKAGE.parents[1]
SRC = PACKAGE / 'src' / 'seo_agents'
SEO_SKILLS = ('seo-audit', 'seo-fix')
SKILL_COPIES = {'agency': PACKAGE / 'skills', 'harness-src': AGENCY / 'boilerplate' / 'harness-src' / 'skills'}
COMMAND = re.compile(r'`(seo-agents [^`]+)`')
SEO_PATH = re.compile(r'context/seo/([A-Za-z0-9_.<>-]+)')
# Engine outputs the skills name that OutputLayout does not list yet (spec A2/C1/content records).
CONTRACT_PATHS = {'changes.json', 'content', 'thresholds.json', 'fix-summary.md'}


def front_matter(text):
    match = re.match(r'---\n(.*?)\n---\n', text, re.S)
    return dict(line.split(':', 1) for line in match.group(1).splitlines() if ':' in line) if match else {}


def options(source, receiver):
    """`--flag` names registered on one argparse receiver (read from source, nothing imported)."""
    return set(re.findall(receiver + r"\.add_argument\('(--[a-z-]+)'", source))


class SeoRunnerSkillsTests(unittest.TestCase):
    def skills(self):
        return {(copy, name): (folder / name / 'SKILL.md').read_text()
                for copy, folder in SKILL_COPIES.items() for name in SEO_SKILLS}

    def test_front_matter_names_and_triggers(self):
        for (copy, name), text in self.skills().items():
            meta = front_matter(text)
            self.assertEqual(meta.get('name', '').strip(), name, copy)
            self.assertTrue(meta.get('description', '').strip(), copy + ' ' + name)
        for copy in SKILL_COPIES:
            self.assertIn('SEO audit', front_matter(self.skills()[(copy, 'seo-audit')])['description'])

    def test_commands_exist_in_the_engine_cli(self):
        main = (SRC / 'main.py').read_text()
        subcommands = set(re.findall(r"commands\.add_parser\('([a-z-]+)'", main))
        tasks_actions = set(re.search(r"tasks\.add_argument\('action', choices=\(([^)]*)\)", main).group(1)
                            .replace("'", '').replace(' ', '').split(','))
        flags = {'local': options(main, 'local'), 'doctor': options(main, 'doctor'),
                 'fix': options((SRC / 'seo_fix' / '__main__.py').read_text(), 'parser'),
                 'tasks': {'--json', '--keep-runs', '--dry-run'},
                 'verdict': options(main, 'verdict'), 'lessons': options(main, 'lessons'),
                 'retro': options(main, 'retro')}
        problems = []
        for (copy, name), text in self.skills().items():
            for command in COMMAND.findall(text):
                words = command.split()
                sub = words[1]
                if sub not in subcommands:
                    problems.append(f'{copy}/{name}: unknown subcommand in `{command}`')
                    continue
                if sub == 'tasks' and words[2] not in tasks_actions:
                    problems.append(f'{copy}/{name}: unknown tasks action in `{command}`')
                unknown = {w for w in words if w.startswith('--')} - flags[sub]
                if unknown:
                    problems.append(f'{copy}/{name}: `{command}` uses unregistered {sorted(unknown)}')
        self.assertEqual(problems, [])

    def test_context_seo_paths_are_in_the_layout(self):
        layout = (SRC / 'shared' / 'workflow_support' / 'output_layout.py').read_text()
        layout += (SRC / 'seo_fix' / 'paths.py').read_text()
        known = set(re.findall(r"self\.(?:root|seo) / '([^']+)'", layout)) | CONTRACT_PATHS
        problems = [f'{copy}/{name}: context/seo/{part}' for (copy, name), text in self.skills().items()
                    for part in SEO_PATH.findall(text) if part.rstrip('.') and part.rstrip('.') not in known]
        self.assertEqual(problems, [])

    def test_agency_and_harness_copies_run_the_same_commands(self):
        skills = self.skills()
        for name in SEO_SKILLS:
            self.assertEqual(COMMAND.findall(skills[('agency', name)]), COMMAND.findall(skills[('harness-src', name)]),
                             name + ': the agency copy and boilerplate/harness-src copy drifted')

    def test_seo_fix_never_commits_and_guards_the_tree(self):
        for copy in SKILL_COPIES:
            text = self.skills()[(copy, 'seo-fix')]
            for banned in ('git commit', 'git push', 'gh pr', 'git stash', 'git reset'):
                self.assertNotIn(banned, text, copy)
            self.assertIn('--allow-dirty', text)
            self.assertIn('switch -c seo/enhancement-', text)
            self.assertIn('--only', text)

    def test_owner_rules_are_stated(self):
        for (copy, name), text in self.skills().items():
            self.assertIn('Work only on the local `<path>`', text, copy + ' ' + name)
            self.assertIn('Shopify admin and WordPress admin stay untouched', text, copy + ' ' + name)
            self.assertIn('you never run them', text, copy + ' ' + name)
        for copy in SKILL_COPIES:
            audit = self.skills()[(copy, 'seo-audit')]
            for needle in ('--llm harness', 'tasks/index.json', 'seo-agents tasks check', 'degraded', 'search intent'):
                self.assertIn(needle, audit, copy)


if __name__ == '__main__':
    unittest.main()
