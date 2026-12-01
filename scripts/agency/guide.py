"""Build the two Shopify guides from one template.

    python3 scripts/agency/guide.py           # writes shopify-one-time.html and shopify-premium.html
    python3 scripts/agency/guide.py --check   # exits 1 if either file is out of date

Tier-only content in the template sits between <!--onet-->…<!--/onet--> (one-time) and <!--prem-->…<!--/prem-->
(premium). Each guide keeps its own tier's blocks and drops the other's. @@NAME@@ tokens are filled per tier.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMPLATE = Path(__file__).with_name('guide.template.html')
TIERS = {
    'one-time': {'TIER': 'one-time', 'TIER_NAME': 'One-time', 'L_SHOPIFY': 'E', 'L_SERVER': 'F', 'L_LIVE': 'G'},
    'premium': {'TIER': 'premium', 'TIER_NAME': 'Premium', 'L_SHOPIFY': 'D', 'L_SERVER': 'E', 'L_LIVE': 'F'},
}
MARK = {'one-time': 'onet', 'premium': 'prem'}


def render(tier):
    html = TEMPLATE.read_text()
    keep, drop = MARK[tier], MARK['premium' if tier == 'one-time' else 'one-time']
    # Markers alone on a line take their line with them; inline markers leave the surrounding spaces alone.
    html = re.sub(rf'^[ \t]*<!--{drop}-->\n.*?^[ \t]*<!--/{drop}-->\n', '', html, flags=re.S | re.M)
    html = re.sub(rf'<!--{drop}-->.*?<!--/{drop}-->', '', html, flags=re.S)
    html = re.sub(rf'^[ \t]*<!--/?{keep}-->\n', '', html, flags=re.M)
    html = re.sub(rf'<!--/?{keep}-->', '', html)
    tokens = dict(TIERS[tier])
    tokens['TITLE'] = f'Shopify {tokens["TIER_NAME"].lower()}: every step from brief to live store'
    tokens['TITLE_SHORT'] = f'Shopify · {tokens["TIER_NAME"]}'
    html = re.sub(r'@@(\w+)@@', lambda m: tokens[m.group(1)], html)
    leftover = re.findall(r'<!--/?(?:onet|prem)-->|@@\w+@@', html)
    if leftover:
        raise SystemExit(f'{tier}: unresolved template markers {sorted(set(leftover))}')
    return html


def outputs():
    return {ROOT / f'shopify-{tier}.html': render(tier) for tier in TIERS}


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
