"""Routes WordPress plugins and theme PHP add: register_post_type / register_taxonomy / add_rewrite_rule / add_rewrite_endpoint.

Scans `modules/**/*.php`, `**/mu-plugins/**/*.php` and the theme's `functions.php` / `inc/**/*.php` with regexes:

    register_post_type('x', [...])   public type -> /<rewrite slug or x>/:slug (+ /<slug> when has_archive);
                                     'public' => false, 'publicly_queryable' => false or 'rewrite' => false -> an
                                     `excluded` row (reason non-public-post-type)
    register_taxonomy('x', ...)      read the same way -> /<rewrite slug or x>/:slug archive
    add_rewrite_rule('re', '...')    a `gap` row carrying the regex (the URL shape is not resolvable statically)
    add_rewrite_endpoint('x', EP_*)  /:page/x
"""

from __future__ import annotations

import re

from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.route_rows_and_file_routing import route_row_record
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.source_bracket_matching import index_after_matching_bracket


REGISTER = re.compile(r"""\b(register_post_type|register_taxonomy)\s*\(\s*['"]([\w-]+)['"]\s*,""")
REWRITE_RULE = re.compile(r"""\badd_rewrite_rule\s*\(\s*(['"])(.+?)\1\s*,\s*(['"])(.*?)\3""")
REWRITE_ENDPOINT = re.compile(r"""\badd_rewrite_endpoint\s*\(\s*['"]([\w-]+)['"]""")
FALSE_FLAG = r"""['"]{key}['"]\s*=>\s*false\b"""
REWRITE_SLUG = re.compile(r"""['"]rewrite['"]\s*=>\s*(?:array\s*\(|\[)[^\]\)]*?['"]slug['"]\s*=>\s*['"]([^'"]+)['"]""", re.S)
HAS_ARCHIVE = re.compile(r"""['"]has_archive['"]\s*=>\s*(true|['"]([^'"]+)['"])""")


def plugin_source_files(files, theme_root=''):
    """PHP files that can register public routes: modules/**, mu-plugins/**, the theme's functions.php and inc/**."""
    prefix = theme_root + '/' if theme_root else ''
    chosen = []
    for path in sorted(files):
        if not path.endswith('.php') or re.search(r'(?:^|/)(?:vendor|node_modules|tests?)/', path):
            continue
        if (re.match(r'^(?:.*/)?modules/', path) or '/mu-plugins/' in '/' + path
                or path == prefix + 'functions.php' or path.startswith(prefix + 'inc/')):
            chosen.append(path)
    return chosen


def _arguments(text, match):
    """The source of the call's argument list after its first argument (string/comment aware)."""
    open_at = text.index('(', match.start())
    return text[match.end():index_after_matching_bracket(text, open_at, '()')]


def _line(text, index):
    return text.count('\n', 0, index) + 1


def wordpress_plugin_routes(files, theme_root=''):
    """URL rows (page / archive / excluded / gap) from plugin and theme PHP registrations."""
    rows, registered = [], set()
    for path in plugin_source_files(files, theme_root):
        text = files[path] or ''
        for match in REGISTER.finditer(text):
            function, name = match.groups()
            if (function, name) in registered:
                continue  # the same module installed twice (modules/ source + mu-plugins copy): first wins
            registered.add((function, name))
            args = _arguments(text, match)
            line = _line(text, match.start())
            non_public = any(re.search(FALSE_FLAG.format(key=key), args) for key in ('public', 'publicly_queryable')) \
                or re.search(FALSE_FLAG.format(key='rewrite'), args)
            if non_public:
                rows.append(route_row_record('/' + name, path, 'wordpress-plugin-routes', kind='excluded', line=line,
                                             reason='non-public-' + ('post-type' if function == 'register_post_type' else 'taxonomy'),
                                             registration=name))
                continue
            slug_match = REWRITE_SLUG.search(args)
            slug = (slug_match.group(1) if slug_match else name).strip('/')
            if function == 'register_taxonomy':
                rows.append(route_row_record(f'/{slug}/:slug', path, 'wordpress-plugin-routes', kind='archive', line=line,
                                             registration=name))
                continue
            rows.append(route_row_record(f'/{slug}/:slug', path, 'wordpress-plugin-routes', line=line, registration=name))
            archive = HAS_ARCHIVE.search(args)
            if archive:
                rows.append(route_row_record('/' + (archive.group(2) or slug).strip('/'), path, 'wordpress-plugin-routes',
                                             kind='archive', line=line, registration=name))
        for match in REWRITE_RULE.finditer(text):
            rows.append(route_row_record('/:rewrite', path, 'wordpress-plugin-routes', kind='gap', gap='add_rewrite_rule',
                                         expression=match.group(2), query=match.group(4), declared_in=path,
                                         line=_line(text, match.start())))
        for match in REWRITE_ENDPOINT.finditer(text):
            rows.append(route_row_record(f'/:page/{match.group(1)}', path, 'wordpress-plugin-routes',
                                         line=_line(text, match.start())))
    return rows
