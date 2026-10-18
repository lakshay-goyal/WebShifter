"""Meaningful tenant theme boundary and unsafe override rejection checks."""
import copy,json
from tenant_theme import export
from build import ROOT
c=json.loads((ROOT/'projects/examples/cedar-tenant.json').read_text())
assert ':root[data-ss-tenant="cedar"]' in export(c)
other=copy.deepcopy(c);other['tenant']='willow';assert 'cedar' not in export(other)
for mutate in [
 lambda x:x.update(tenant='cedar"] body'),
 lambda x:x['theme'].update(brand='unknown'),
 lambda x:x.update(tokenOverrides={'semantic.no-such-token':1}),
 lambda x:x.update(tokenOverrides={'semantic.control.height':{'value':20,'unit':'px'}}),
 lambda x:x.update(tokenOverrides={'semantic.color.action':{'colorSpace':'srgb','components':[1,1,1]}}),
 lambda x:x.update(tokenOverrides={'semantic.font.body':['bad; CSS']}),
]:
 bad=copy.deepcopy(c);mutate(bad)
 try:export(bad)
 except (ValueError,TypeError):pass
 else:raise AssertionError('Unsafe config accepted: '+str(bad))
print('PASS: tenant scoping, distinct tenants, invalid ID/theme/token, small targets, contrast and font injection')
