"""Static partial evaluator for computed head values (React Router `meta()`, Hydrogen `getSeoMeta`).

`formatPageTitle("Product", shopName)` with `formatPageTitle = (page, shop) => \\`${page} · ${shop}\\`` and
`shopName = getShopNameFromRootMatch(matches[0])` evaluates to the template `"Product · {shop.name}"`: literals and
template strings are inlined, `a + b` is concatenated, calls to same-repo functions whose body is one returned
string are inlined (depth <= 3), and values read from route `matches` / `data` / `loaderData` become `{slot}`
placeholders carrying where they come from. Anything else leaves the expression unevaluated (template None).
"""

from __future__ import annotations

import posixpath
import re

from seo_agents.codebase_exploration.source_code_analysis.source_parsing.element_index.tree_sitter_parser_cache import PROCESS_TREE_SITTER_PARSER_CACHE

MAX_CALL_DEPTH = 3
WRAPPERS = {'parenthesized_expression', 'as_expression', 'satisfies_expression', 'non_null_expression', 'await_expression'}
LOADER_ROOTS = {'data', 'loaderData'}
SCRIPT_SUFFIXES = ('', '.ts', '.tsx', '.js', '.jsx', '.mjs', '/index.ts', '/index.tsx', '/index.js')


class _Unresolved(Exception):
    """The expression depends on something the evaluator cannot see statically."""


def _parse(source, file=''):
    language = 'tsx' if file.endswith(('.tsx', '.jsx')) else 'ts'
    data = source.encode()
    return PROCESS_TREE_SITTER_PARSER_CACHE.parser_for(language).parse(data).root_node, data


def _slot_name(identifier):
    """`shopName` -> `shop.name`; `data.product.title` -> `product.title`."""
    return re.sub(r'(?<=[a-z0-9])([A-Z])', r'.\1', identifier).lower()


def _loader_dependency(text):
    """'root-loader' for `matches[0]` / the root match, 'route-loader' for data/loaderData, else None."""
    if re.search(r'\bmatches\s*\[\s*0\s*\]|\bmatches\b.*["\']root["\']', text):
        return 'root-loader'
    if re.search(r'\bmatches\b', text) or re.search(r'\b(?:data|loaderData)\b', text):
        return 'route-loader'
    return None


class _FileFacts:
    """Top-level functions and the const bindings (top level and inside meta-like functions) of one file."""

    def __init__(self, source, file):
        self.root, self.data = _parse(source, file)
        self.functions, self.bindings, self.params = {}, {}, set()
        stack = [self.root]
        while stack:
            node = stack.pop()
            stack.extend(node.named_children)
            if node.type == 'function_declaration' and node.child_by_field_name('name') is not None:
                self.functions[self.text(node.child_by_field_name('name'))] = node
            elif node.type == 'variable_declarator':
                name, value = node.child_by_field_name('name'), node.child_by_field_name('value')
                if name is None or value is None or name.type != 'identifier':
                    continue
                if value.type in {'arrow_function', 'function_expression', 'function'}:
                    self.functions[self.text(name)] = value
                else:
                    self.bindings.setdefault(self.text(name), value)

    def text(self, node):
        return self.data[node.start_byte:node.end_byte].decode('utf-8', 'replace')


class MetaExpressionEvaluator:
    """Evaluates expressions of one repository; files come from `ctx.files`, imports from `ctx.imports`."""

    def __init__(self, ctx):
        self.ctx = ctx
        self.facts = {}

    def file_facts(self, file):
        if file not in self.facts:
            source = (getattr(self.ctx, 'files', None) or {}).get(file)
            self.facts[file] = _FileFacts(source, file) if source is not None else None
        return self.facts[file]

    def resolve_import(self, file, name):
        """The file an imported name is defined in, or None."""
        target = (getattr(self.ctx, 'imports', None) or {}).get(file, {}).get(name)
        files = getattr(self.ctx, 'files', None) or {}
        if not target:
            return None
        if target in files:
            return target
        if target.startswith('.'):
            base = posixpath.normpath(posixpath.join(posixpath.dirname(file), target))
        elif target.startswith(('~/', '@/')):
            app = re.match(r'^(.*?(?:^|/)app)/', file)
            base = (app.group(1) if app else 'app') + '/' + target[2:]
        else:
            return None
        return next((base + suffix for suffix in SCRIPT_SUFFIXES if base + suffix in files), None)

    def function(self, file, name):
        """(facts, function node) for a function visible in `file` (same file or imported), or (None, None)."""
        facts = self.file_facts(file)
        if facts is not None and name in facts.functions:
            return facts, facts.functions[name]
        target = self.resolve_import(file, name)
        target_facts = self.file_facts(target) if target else None
        if target_facts is not None and name in target_facts.functions:
            return target_facts, target_facts.functions[name]
        return None, None

    # -- evaluation -------------------------------------------------------------------------------------------
    def evaluate(self, node, facts, file, scope, depth, parts):
        while node.type in WRAPPERS and node.named_children:
            node = node.named_children[0]
        kind = node.type
        if kind == 'string':
            parts.append({'literal': facts.text(node)[1:-1]})
        elif kind == 'template_string':
            for child in node.children:
                if child.type == 'string_fragment':
                    parts.append({'literal': facts.text(child)})
                elif child.type == 'template_substitution' and child.named_children:
                    self.evaluate(child.named_children[0], facts, file, scope, depth, parts)
                elif child.type == 'escape_sequence':
                    parts.append({'literal': facts.text(child).encode().decode('unicode_escape', 'ignore')})
        elif kind == 'binary_expression' and node.child_by_field_name('operator') is not None \
                and facts.text(node.child_by_field_name('operator')) == '+':
            self.evaluate(node.child_by_field_name('left'), facts, file, scope, depth, parts)
            self.evaluate(node.child_by_field_name('right'), facts, file, scope, depth, parts)
        elif kind == 'identifier':
            self.identifier(facts.text(node), facts, file, scope, depth, parts)
        elif kind == 'member_expression':
            text = facts.text(node).replace('?.', '.')
            root = text.split('.')[0].split('[')[0]
            if root in scope and isinstance(scope[root], dict) and scope[root].get('slot_source'):
                parts.append({'slot': '.'.join(text.split('.')[1:]) or root, 'depends_on': scope[root]['slot_source'],
                              'data_source': text})
            elif root in LOADER_ROOTS or root == 'matches':
                path = '.'.join(text.split('.')[1:]) or root
                parts.append({'slot': path, 'depends_on': _loader_dependency(text) or 'route-loader', 'data_source': text})
            else:
                raise _Unresolved(text)
        elif kind == 'call_expression':
            self.call(node, facts, file, scope, depth, parts)
        else:
            raise _Unresolved(facts.text(node))

    def identifier(self, name, facts, file, scope, depth, parts):
        if name in scope:
            bound = scope[name]
            if isinstance(bound, list):
                parts.extend(bound)
                return
            if isinstance(bound, dict) and bound.get('slot_source'):
                parts.append({'slot': _slot_name(name), 'depends_on': bound['slot_source']})
                return
            raise _Unresolved(name)
        for source_facts in (facts, self.file_facts(file)):
            if source_facts is None or name not in source_facts.bindings:
                continue
            value = source_facts.bindings[name]
            dependency = _loader_dependency(source_facts.text(value))
            if dependency:
                parts.append({'slot': _slot_name(name), 'depends_on': dependency, 'data_source': source_facts.text(value)[:120]})
                return
            self.evaluate(value, source_facts, file, scope, depth, parts)
            return
        raise _Unresolved(name)

    def call(self, node, facts, file, scope, depth, parts):
        callee = node.child_by_field_name('function')
        name = facts.text(callee) if callee is not None else ''
        if depth >= MAX_CALL_DEPTH or callee is None or callee.type != 'identifier':
            raise _Unresolved(name)
        target_facts, function = self.function(file, name)
        if function is None:
            raise _Unresolved(name)
        body = function.child_by_field_name('body')
        returned = body
        if body is not None and body.type == 'statement_block':
            statements = [c for c in body.named_children if c.type != 'comment']
            if len(statements) != 1 or statements[0].type != 'return_statement' or not statements[0].named_children:
                raise _Unresolved(name)
            returned = statements[0].named_children[0]
        if returned is None:
            raise _Unresolved(name)
        params = function.child_by_field_name('parameters')
        names = []
        for param in (params.named_children if params is not None else []):
            identifier = param.child_by_field_name('pattern') or param.child_by_field_name('name') or param
            names.append(target_facts.text(identifier) if identifier.type == 'identifier' else None)
        arguments = node.child_by_field_name('arguments')
        args = [a for a in (arguments.named_children if arguments is not None else []) if a.type != 'comment']
        inner = {}
        for index, param_name in enumerate(names):
            if param_name is None or index >= len(args):
                continue
            argument_parts = []
            self.evaluate(args[index], facts, file, scope, depth, argument_parts)
            inner[param_name] = argument_parts
        target_file = file if target_facts is self.file_facts(file) else (self.resolve_import(file, name) or file)
        self.evaluate(returned, target_facts, target_file, inner, depth + 1, parts)


def _template(parts):
    out = []
    for part in parts:
        out.append(part['literal'] if 'literal' in part else '{' + part['slot'] + '}')
    return ''.join(out)


def evaluate_meta_expression(expr_node_text, file, ctx, evaluator=None):
    """{'template': str | None, 'parts': [...], 'depends_on': [...]} for one computed head expression in `file`.

    `parts` are {'literal': str} or {'slot': name, 'depends_on': 'root-loader' | 'route-loader' | ...}; template is
    None when any part cannot be resolved statically."""
    evaluator = evaluator or _evaluator_for(ctx)
    # The expression is parsed on its own; names in it are looked up in the file it came from.
    expression = _FileFacts('(' + expr_node_text + ');', file or 'expr.ts')
    statement = expression.root.named_children[0] if expression.root.named_children else None
    node = statement.named_children[0] if statement is not None and statement.named_children else None
    if node is None:
        return {'template': None, 'parts': [], 'depends_on': []}
    parts = []
    try:
        evaluator.evaluate(node, expression, file, {}, 0, parts)
    except (_Unresolved, RecursionError):
        return {'template': None, 'parts': [], 'depends_on': []}
    merged = []
    for part in parts:
        if 'literal' in part and merged and 'literal' in merged[-1]:
            merged[-1] = {'literal': merged[-1]['literal'] + part['literal']}
        else:
            merged.append(part)
    depends = list(dict.fromkeys(p['depends_on'] for p in merged if 'depends_on' in p))
    return {'template': _template(merged), 'parts': merged, 'depends_on': depends}


def _evaluator_for(ctx):
    """One evaluator per SourceLensContext (cached on it), so each file is parsed once."""
    if ctx is None:
        return MetaExpressionEvaluator(None)
    cached = getattr(ctx, '_meta_expression_evaluator', None)
    if cached is None:
        cached = MetaExpressionEvaluator(ctx)
        try:
            ctx._meta_expression_evaluator = cached
        except AttributeError:
            pass
    return cached
