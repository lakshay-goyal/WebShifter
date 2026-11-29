"""React Router 7 config routes: `app/routes.ts` built from `@react-router/dev/routes` helpers.

`index(file)`, `route(path, file, [options], [children])`, `layout(file, [options], children)`, `prefix(path, children)`
and spreads of them are walked with tree-sitter. Route files resolve against `appDirectory` from
`react-router.config.*` (default `app`). `flatRoutes()` delegates to the flat-file adapter; any other non-literal
entry becomes a `gap` row so it stays visible. Without a `routes.ts` the flat-file adapter runs as before.
"""

from __future__ import annotations

import posixpath
import re
from typing import NamedTuple

from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.file_system_router_adapters import remix_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.route_rows_and_file_routing import route_row_record
from seo_agents.codebase_exploration.source_code_analysis.source_parsing.element_index.tree_sitter_parser_cache import PROCESS_TREE_SITTER_PARSER_CACHE

ADAPTER = 'react-router-config'
WRAPPERS = {'satisfies_expression', 'as_expression', 'parenthesized_expression', 'await_expression', 'non_null_expression'}
CONFIG_NAMES = ('react-router.config.ts', 'react-router.config.js', 'react-router.config.mjs', 'react-router.config.mts')
INTERNAL_TOOL_URL = re.compile(r'^/(?:design-system|design-preview|sections)$')


class ConfigRoute(NamedTuple):
    """One entry of a route config: kind is index | route | layout | flat-routes | gap."""
    kind: str
    url: str | None
    file: str | None
    line: int
    layouts: tuple = ()


def parse_route_config(source):
    """[ConfigRoute] for every helper call in the default export of a routes.ts source, in declaration order."""
    data = source.encode()
    root = PROCESS_TREE_SITTER_PARSER_CACHE.parser_for('ts').parse(data).root_node

    def text(node):
        return data[node.start_byte:node.end_byte].decode('utf-8', 'replace')

    def literal(node):
        if node is not None and node.type == 'string':
            return text(node)[1:-1]
        if node is not None and node.type == 'template_string' and '${' not in text(node):
            return text(node)[1:-1]
        return None

    def unwrap(node):
        while node.type in WRAPPERS and node.named_children:
            node = node.named_children[0]
        return node

    def join(base, path):
        return posixpath.join(base or '/', path or '')

    def walk(node, base, layouts, out):
        node = unwrap(node)
        line = node.start_point.row + 1
        if node.type == 'array':
            for child in node.named_children:
                if child.type != 'comment':
                    walk(child, base, layouts, out)
            return
        if node.type == 'spread_element' and node.named_children:
            walk(node.named_children[0], base, layouts, out)
            return
        if node.type == 'call_expression' and node.child_by_field_name('function') is not None:
            name = text(node.child_by_field_name('function')).split('.')[-1]
            arguments = node.child_by_field_name('arguments')
            args = [unwrap(a) for a in (arguments.named_children if arguments is not None else []) if a.type != 'comment']
            children = args[-1] if args and args[-1].type == 'array' else None
            if name == 'index' and args and literal(args[0]) is not None:
                out.append(ConfigRoute('index', base or '/', literal(args[0]), line, tuple(layouts)))
                return
            if name == 'route' and len(args) >= 2 and literal(args[0]) is not None and literal(args[1]) is not None:
                url = join(base, literal(args[0]))
                out.append(ConfigRoute('route', url, literal(args[1]), line, tuple(layouts)))
                if children is not None:
                    walk(children, url, layouts + [literal(args[1])], out)
                return
            if name == 'layout' and args and literal(args[0]) is not None:
                out.append(ConfigRoute('layout', None, literal(args[0]), line, tuple(layouts)))
                if children is not None:
                    walk(children, base, layouts + [literal(args[0])], out)
                return
            if name == 'prefix' and len(args) >= 2 and literal(args[0]) is not None:
                walk(args[1], join(base, literal(args[0])), layouts, out)
                return
            if name == 'flatRoutes':
                out.append(ConfigRoute('flat-routes', base or None, None, line, tuple(layouts)))
                return
        out.append(ConfigRoute('gap', text(node)[:120], None, line, tuple(layouts)))

    out = []
    for statement in root.named_children:
        if statement.type == 'export_statement' and statement.child_by_field_name('value') is not None:
            walk(statement.child_by_field_name('value'), '', [], out)
    return out


def _app_directory(files):
    """`appDirectory` from react-router.config.* (default 'app'), without leading './' or trailing '/'."""
    for name in CONFIG_NAMES:
        match = re.search(r'''appDirectory\s*:\s*['"`]([^'"`]+)['"`]''', files.get(name, ''))
        if match:
            return match.group(1).strip().removeprefix('./').strip('/') or 'app'
    return 'app'


def route_config_path(files, app_dir=None):
    """The routes config file of a React Router 7 app (`<appDirectory>/routes.ts|.js|...`), or None."""
    app_dir = app_dir or _app_directory(files)
    return next((f'{app_dir}/routes.{ext}' for ext in ('ts', 'tsx', 'js', 'mjs', 'mts') if f'{app_dir}/routes.{ext}' in files), None)


def react_router_routes(files):
    """URL rows from `app/routes.ts`; flat-file routes when the config calls `flatRoutes()` or does not exist."""
    app_dir = _app_directory(files)
    config = route_config_path(files, app_dir)
    if config is None:
        return remix_routes(files)
    rows, flat = [], False
    for entry in parse_route_config(files[config]):
        if entry.kind == 'flat-routes':
            flat = True
            continue
        if entry.kind == 'gap':
            rows.append(route_row_record('/', config, ADAPTER, kind='gap', gap='unresolved-route-config-entry',
                                         expression=entry.url, declared_in=config, line=entry.line))
            continue
        if entry.kind == 'layout':
            rows.append(route_row_record('/', f'{app_dir}/{entry.file}', ADAPTER, kind='layout', line=entry.line,
                                         declared_in=config))
            continue
        extra = {'line': entry.line, 'declared_in': config}
        if entry.layouts:
            extra['layout_files'] = [f'{app_dir}/{f}' for f in entry.layouts]
        template = f'{app_dir}/{entry.file}'
        if entry.url.rstrip('/').split('/')[-1] == '*':
            rows.append(route_row_record(entry.url, template, ADAPTER, kind='not-found', catch_all=True, **extra))
            continue
        row = route_row_record(entry.url, template, ADAPTER, **extra)
        if INTERNAL_TOOL_URL.match(row['url']):
            row['internal_candidate'] = True
        rows.append(row)
    if flat:
        rows += remix_routes(files)
    return rows
