#!/usr/bin/env python3
"""Build GO-LIVE-CLI.html from GO-LIVE-CLI.md and template.html.

Run from anywhere:  python3 scripts/go-live/build.py
The Markdown stays the source of truth; re-run this after every change to it.
"""
import html
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SRC = ROOT / 'GO-LIVE-CLI.md'
OUT = ROOT / 'GO-LIVE-CLI.html'
TPL = HERE / 'template.html'

# Short station names and metro line per part (1 build, 2 grow, 3 host, 4 launch, 0 branch/appendix).
PARTS = {
    '0': ('How it|fits', 1), '1': ('Machine|setup', 1), '2': ('Create|client', 1), '3': ('Client|inputs', 1),
    '4': ('Build with|harness', 1), '5': ('SEO audit|and fix', 2), '6': ('Plugin|content', 2),
    '7': ('Shopify|locally', 2), '8': ('Third-party|credentials', 3), '9': ('Prepare|the VPS', 3),
    '10': ('Deploy on|the VPS', 3), '11': ('Connect|plugins', 4), '12': ('Go|live', 4),
    '13': ('End-to-end|checks', 4), '14': ('Updates and|next client', 4), '15': ('WordPress|branch', 0),
    'A': ('Trouble-|shooting', 0), 'B': ('Heeman|clients', 0),
}

FENCE = re.compile(r'^(`{3,})(.*)$')
LIST = re.compile(r'^([-*]|\d+\.)\s+(.*)$')
HEAD = re.compile(r'^(#{1,6})\s+(.*)$')
TAG = re.compile(r'\[((?:Browser|Claude Code|Once)(?:, [^\]]*)?)\]')
TAG_CLASS = {'Browser': 'browser', 'Claude Code': 'claude', 'Once': 'once'}


def slug(text, seen):
    s = re.sub(r'[^\w\- ]', '', text.lower()).replace(' ', '-')
    base, n = s, 1
    while s in seen:
        s = f'{base}-{n}'
        n += 1
    seen.add(s)
    return s


def badge(match):
    out = []
    for part in match.group(1).split(', '):
        cls = TAG_CLASS.get(part)
        out.append(f'<span class="tag {cls}">{part}</span>' if cls else f'<span class="tag-note">{part}</span>')
    return ' '.join(out)


def inline(text):
    keep = []

    def stash(value):
        keep.append(value)
        return f'\x00{len(keep) - 1}\x00'

    text = re.sub(r'`([^`]+)`', lambda m: stash(f'<code>{html.escape(m.group(1))}</code>'), text)
    text = re.sub(r'\\([<>|*_\[\]#`\\])', lambda m: stash(html.escape(m.group(1))), text)
    text = html.escape(text, quote=False)
    text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', lambda m: f'<a href="{m.group(2)}">{m.group(1)}</a>', text)
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'(?<![*\w])\*(?![\s*])(.+?)(?<![\s*])\*(?![*\w])', r'<em>\1</em>', text)
    text = TAG.sub(badge, text)
    return re.sub(r'\x00(\d+)\x00', lambda m: keep[int(m.group(1))], text)


def shell(code):
    code = html.escape(code, quote=False)
    code = re.sub(r'(^|\s)(#\s[^\n]*)', r'\1<span class="c">\2</span>', code)
    return re.sub(r'\$(\{[A-Za-z_][A-Za-z0-9_]*\}|[A-Z_][A-Z0-9_]*)', r'<span class="v">$\1</span>', code)


def code_block(code, lang):
    if 'export AGENCY=' in code:
        rows = []
        for line in code.splitlines():
            m = re.match(r'export (\w+)=(\S+)\s*(?:#\s*(.*))?$', line)
            if m:
                rows.append({'k': m.group(1), 'v': m.group(2), 'note': m.group(3) or ''})
        return ('<div class="envb" id="envb" data-rows="' + html.escape(json.dumps(rows)) + '"></div>')
    body = shell(code) if lang in ('bash', 'sh', '') else html.escape(code, quote=False)
    label = lang or 'text'
    return (f'<div class="code"><div class="code-h"><span>{label}</span>'
            f'<button class="copy" type="button">Copy</button></div><pre><code>{body}</code></pre></div>')


def indent(line):
    return len(line) - len(line.lstrip(' '))


def starts_block(line):
    return bool(FENCE.match(line) or HEAD.match(line) or LIST.match(line) or line.startswith('>')
                or line.startswith('|') or re.match(r'^-{3,}\s*$', line))


def table(rows):
    def cells(row):
        row = row.strip().replace('\\|', '\x01')
        return [c.strip().replace('\x01', '\\|') for c in row.strip('|').split('|')]

    head, body = cells(rows[0]), [cells(r) for r in rows[2:]]
    wordy = sum(len(c) for r in body for c in r) / max(1, len(body)) > 60
    out = [f'<div class="scroll"><table class="{"stack" if wordy else ""}"><thead><tr>']
    out += [f'<th>{inline(h)}</th>' for h in head]
    out.append('</tr></thead><tbody>')
    for r in body:
        first = r[0].lower() if r else ''
        tier = ' data-tier="one-time"' if '(one-time)' in first else ' data-tier="premium"' if '(premium)' in first else ''
        out.append(f'<tr{tier}>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>')
    out.append('</tbody></table></div>')
    return ''.join(out)


def blocks(lines):
    """Return a list of (kind, payload) blocks for a run of Markdown lines."""
    out, i, n = [], 0, len(lines)
    while i < n:
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        m = FENCE.match(line)
        if m:
            j, buf = i + 1, []
            while j < n and not lines[j].startswith(m.group(1)):
                buf.append(lines[j])
                j += 1
            out.append(('code', code_block('\n'.join(buf), m.group(2).strip())))
            i = j + 1
            continue
        m = HEAD.match(line)
        if m:
            out.append(('h', (len(m.group(1)), m.group(2).strip())))
            i += 1
            continue
        if re.match(r'^-{3,}\s*$', line):
            i += 1
            continue
        if line.startswith('|') and i + 1 < n and re.match(r'^\|[\s:|-]+\|\s*$', lines[i + 1]):
            j = i
            while j < n and lines[j].startswith('|'):
                j += 1
            out.append(('table', table(lines[i:j])))
            i = j
            continue
        if line.startswith('>'):
            j = i
            while j < n and lines[j].startswith('>'):
                j += 1
            inner = render([re.sub(r'^> ?', '', l) for l in lines[i:j]])
            out.append(('quote', '<blockquote class="prompt"><button class="copy" type="button">Copy prompt</button>'
                                 f'<div class="q">{inner}</div></blockquote>'))
            i = j
            continue
        m = LIST.match(line)
        if m:
            ordered = m.group(1)[0].isdigit()
            items = []
            while i < n:
                m = LIST.match(lines[i])
                if not m or m.group(1)[0].isdigit() != ordered:
                    break
                width = len(lines[i]) - len(m.group(2))
                body = [m.group(2)]
                i += 1
                while i < n:
                    l = lines[i]
                    if not l.strip():
                        k = i
                        while k < n and not lines[k].strip():
                            k += 1
                        if k < n and indent(lines[k]) >= 2:
                            body += [''] * (k - i)
                            i = k
                            continue
                        break
                    if indent(l) >= 2:
                        body.append(l[min(indent(l), width):])
                        i += 1
                        continue
                    break
                items.append(blocks(body))
                k = i
                while k < n and not lines[k].strip():
                    k += 1
                nxt = LIST.match(lines[k]) if k < n else None
                if nxt and nxt.group(1)[0].isdigit() == ordered:
                    i = k
                    continue
                break
            out.append(('list', (ordered, items)))
            continue
        j, buf = i, []
        while j < n and lines[j].strip() and not (j > i and starts_block(lines[j])):
            buf.append(lines[j].strip())
            j += 1
        out.append(('p', inline(' '.join(buf))))
        i = j
    return out


def tier_of(text):
    t = text.lower()
    one = 'one-time tier' in t or 'one-time only' in t
    prem = 'premium tier' in t or 'premium only' in t
    return 'one-time' if one and not prem else 'premium' if prem and not one else ''


def render_list(ordered, items, steps=None):
    tag = 'ol' if ordered else 'ul'
    out = [f'<{tag}>']
    for item in items:
        attrs, lead, strong = '', '', None
        first = item[0] if item else None
        if steps is not None and first and first[0] == 'p' and first[1].startswith('<strong>'):
            strong = re.sub(r'<[^>]+>', '', first[1].split('</strong>')[0])
            if not (strong.rstrip().endswith(('.', ':')) or 'class="tag' in first[1].split('</strong>')[0]
                    or any(k == 'code' for k, _ in item)):
                strong = None
        if steps is not None and first and first[0] == 'p' and first[1].startswith('<strong>') and strong:
            sid = 's-' + slug(strong[:48], steps['seen'])
            steps['ids'].append(sid)
            tier = tier_of(strong)
            attrs = f' class="step" id="{sid}"' + (f' data-tier="{tier}"' if tier else '')
            lead = f'<button class="tick" type="button" aria-pressed="false" aria-label="Mark step done" data-step="{sid}"></button>'
        inner = []
        for idx, (kind, payload) in enumerate(item):
            if idx == 0 and kind == 'p':
                inner.append(f'<div class="lead">{payload}</div>' if lead else payload)
            else:
                inner.append(block_html(kind, payload))
        out.append(f'<li{attrs}>{lead}<div class="body">' + ''.join(inner) + '</div></li>')
    out.append(f'</{tag}>')
    return ''.join(out)


def block_html(kind, payload, steps=None):
    if kind == 'p':
        return f'<p>{payload}</p>'
    if kind == 'list':
        return render_list(*payload, steps=steps)
    if kind == 'h':
        level, text = payload
        return f'<h{level + 1}>{inline(text)}</h{level + 1}>'
    return payload


def render(lines):
    return ''.join(block_html(k, p) for k, p in blocks(lines))


def build():
    lines = SRC.read_text(encoding='utf-8').splitlines()
    seen, parts, out = set(), [], []
    section = sub = None
    skipping = True
    for kind, payload in blocks(lines):
        if kind == 'h' and payload[0] == 2:
            text = payload[1]
            skipping = text.lower() == 'contents'
            if sub:
                out.append('</div>')
                sub = None
            if section:
                out.append('</section>')
                section = None
            if skipping:
                continue
            m = re.match(r'(Part|Appendix) (\w+): (.*)', text)
            num, title = (m.group(2), m.group(3)) if m else ('', text)
            pid = slug(text, seen)
            short, line = PARTS.get(num, (title, 0))
            section = {'id': pid, 'num': num, 'short': short, 'line': line, 'title': title, 'steps': [],
                       'kind': m.group(1) if m else ''}
            parts.append(section)
            out.append(f'<section class="part" id="{pid}" data-line="{line}"><header class="ph">'
                       f'<span class="roundel">{html.escape(num)}</span><div><span class="pk">'
                       f'{html.escape(section["kind"])} {html.escape(num)}</span><h2>{inline(title)}</h2></div></header>')
            continue
        if skipping or section is None:
            continue
        if kind == 'h' and payload[0] == 3:
            if sub:
                out.append('</div>')
            text = payload[1]
            tier = tier_of(text) or ('premium' if '(premium only)' in text.lower() else '')
            sid = slug(text, seen)
            out.append(f'<div class="sub"{f" data-tier={chr(34)}{tier}{chr(34)}" if tier else ""}>'
                       f'<h3 id="{sid}">{inline(text)}</h3>')
            sub = True
            continue
        steps = {'seen': seen, 'ids': section['steps']}
        out.append(block_html(kind, payload, steps=steps))
    if sub:
        out.append('</div>')
    if section:
        out.append('</section>')
    meta = [{k: p[k] for k in ('id', 'num', 'short', 'line', 'title', 'steps')} for p in parts]
    page = TPL.read_text(encoding='utf-8')
    page = page.replace('<!--DOC-->', ''.join(out))
    page = page.replace('/*PARTS*/[]', json.dumps(meta).replace('</', '<\\/'))
    OUT.write_text(page, encoding='utf-8')
    total = sum(len(p['steps']) for p in parts)
    print(f'Wrote {OUT.relative_to(ROOT)}: {len(parts)} parts, {total} checkable steps, {len(page) // 1024} KiB')


if __name__ == '__main__':
    build()
