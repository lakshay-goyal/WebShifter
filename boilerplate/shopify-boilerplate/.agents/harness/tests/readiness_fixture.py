"""Synthetic protocol input; never a real merchant approval or launch record."""
import hashlib
import json

from tests.research_fixture import seed_research


def seed_readiness(root, business='context/intake/business.md'):
    seed_research(root)
    def put(path, value):
        dest=root/path;dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_text(json.dumps(value))
    sources=[]
    for relative in [business, 'context/intake/guidelines.md']:
        path=root/relative;path.parent.mkdir(parents=True,exist_ok=True)
        if not path.exists():path.write_text('Synthetic protocol fixture; no real client facts')
        sources.append({'path':relative,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
    project=json.loads((root/'context/project.json').read_text())
    record={'schema_version':1,'client_id':project['client_id'],'target':'production',
            'implementation':'hydrogen_typescript' if project['platform']=='shopify' else 'wordpress_native',
            'inputs':{'business':[sources[0]],'guidelines':sources[1]},'assets':[],
            'capabilities':[{'id':name,'status':'not_required','basis':'Synthetic content-editing protocol only','blocks_launch':False}
                            for name in ['catalog','payments','delivery','tax','policies','access','integrations']],
            'assumptions':[]}
    put('context/design/build-readiness.json',record)
    (root/'context/design/asset-plan.md').write_text('Synthetic content-only fixture; no production media required')
    coverage=root/'context/intake-coverage.json'
    if coverage.exists():
        data=json.loads(coverage.read_text())
        covered={row['path'] for row in data.get('sources',[])}
        data['sources'] += [{**row,'sections':['synthetic'],'status':'read'} for row in sources if row['path'] not in covered]
        put('context/intake-coverage.json',data)
    return record
