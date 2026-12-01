"""Build the four client guides (Shopify and WordPress, one-time and premium) from one shell and two bodies.

    python3 scripts/agency/guide.py           # writes boilerplate/{shopify,wordpress}-{one-time,premium}.html
    python3 scripts/agency/guide.py --check   # exits 1 if any of them is out of date

guide.template.html is the shared page: styles, masthead, script. Its @@BODY@@ is replaced by the platform's article,
guide.shopify.html or guide.wordpress.html. Tier-only content sits between <!--onet-->…<!--/onet--> (one-time) and
<!--prem-->…<!--/prem--> (premium); platform-only content in the shell sits between <!--shop-->…<!--/shop--> and
<!--wp-->…<!--/wp-->. Each guide keeps its own blocks and drops the others. @@NAME@@ tokens are filled per guide.

Each guide is a plain-language article a client can read. Anything inside class="op" or class="team-only" shows only
in the page's Team view: keep commands, file names and keys there, and the client-facing text free of them. The form's
keys come from client.example.env (minus the other platform's keys below): keep it in step with gen.py. Every
./agency step task needs a step card in each body (test_guide.py).
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
TEMPLATE = HERE / 'guide.template.html'
EXAMPLE = HERE / 'client.example.env'
OUT = ROOT / 'boilerplate'
TIERS = {
    'one-time': {'TIER': 'one-time', 'TIER_NAME': 'One-time'},
    'premium': {'TIER': 'premium', 'TIER_NAME': 'Premium'},
}
PLATFORMS = {
    # NS keeps each platform's saved form and progress apart in the browser ('' keeps the older Shopify keys).
    'shopify': {'PLATFORM': 'shopify', 'PLATFORM_NAME': 'Shopify', 'NS': '', 'OTHER': 'wordpress', 'OTHER_NAME': 'WordPress'},
    'wordpress': {'PLATFORM': 'wordpress', 'PLATFORM_NAME': 'WordPress', 'NS': 'wordpress-', 'OTHER': 'shopify', 'OTHER_NAME': 'Shopify'},
}
# Config keys a platform's form leaves out (the CLI falls back to its defaults).
NOT_ON = {
    'shopify': set(),
    'wordpress': {'SHOP', 'SHOPIFY_ADMIN_TOKEN', 'PORT_BASE', 'DNS_AT_HOSTINGER'},
}
MARK = {'one-time': 'onet', 'premium': 'prem', 'shopify': 'shop', 'wordpress': 'wp'}
GUIDES = [(p, t) for p in PLATFORMS for t in TIERS]


def keys(platform):
    every = re.findall(r'^([A-Z_]+)=', EXAMPLE.read_text(), re.M)
    return [k for k in every if k not in NOT_ON[platform]]


def strip(html, keep, drop):
    # Markers alone on a line take their line with them; inline markers leave the surrounding text alone.
    for d in drop:
        html = re.sub(rf'^[ \t]*<!--{d}-->\n.*?^[ \t]*<!--/{d}-->\n', '', html, flags=re.S | re.M)
        html = re.sub(rf'<!--{d}-->.*?<!--/{d}-->', '', html, flags=re.S)
    for k in keep:
        html = re.sub(rf'^[ \t]*<!--/?{k}-->\n', '', html, flags=re.M)
        html = re.sub(rf'<!--/?{k}-->', '', html)
    return html


def render(platform, tier):
    body = (HERE / f'guide.{platform}.html').read_text()
    html = TEMPLATE.read_text().replace('@@BODY@@', body.rstrip('\n'))
    other_tier = 'premium' if tier == 'one-time' else 'one-time'
    other_platform = PLATFORMS[platform]['OTHER']
    html = strip(html, [MARK[tier], MARK[platform]], [MARK[other_tier], MARK[other_platform]])
    tokens = {**TIERS[tier], **PLATFORMS[platform]}
    tokens['TITLE'] = f'{tokens["PLATFORM_NAME"]} {tokens["TIER_NAME"].lower()}: every step from brief to live store'
    tokens['KEYS'] = ','.join(f"'{k}'" for k in keys(platform))
    html = re.sub(r'@@(\w+)@@', lambda m: tokens[m.group(1)], html)
    leftover = re.findall(r'<!--/?(?:onet|prem|shop|wp)-->|@@\w+@@', html)
    if leftover:
        raise SystemExit(f'{platform}-{tier}: unresolved template markers {sorted(set(leftover))}')
    return html


def outputs():
    return {OUT / f'{platform}-{tier}.html': render(platform, tier) for platform, tier in GUIDES}


def main(argv):
    stale = []
    for path, html in outputs().items():
        if '--check' in argv:
            if not path.exists() or path.read_text() != html:
                stale.append(path.name)
        else:
            path.write_text(html)
            print(f'wrote {path.relative_to(ROOT)}')
    if stale:
        print('out of date: ' + ', '.join(stale) + ' (run python3 scripts/agency/guide.py)')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
