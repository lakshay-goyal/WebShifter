"""Validate and export one independently scoped client theme from DTCG values."""
from pathlib import Path
import argparse,json,re,sys
import build

def luminance(value):
    values=value['components'];linear=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values]
    return sum(a*b for a,b in zip(linear,[.2126,.7152,.0722]))
def export(config):
    tenant=config['tenant'];theme=config['theme'];cfg=build.read('tokens/design-tokens.build.json')
    if not re.fullmatch(r'[a-z][a-z0-9-]{0,62}',tenant):raise ValueError('Invalid tenant ID')
    brand,mode,density=(theme[k] for k in ('brand','mode','density'))
    if brand not in cfg['themes'] or mode not in ('light','dark') or density not in ('comfortable',*cfg['densities']):raise ValueError('Unknown theme selection')
    base={}
    for path in cfg['base']:base.update(build.flatten(build.read(path)))
    overrides={}
    for name,value in config.get('tokenOverrides',{}).items():
        if not name.startswith('semantic.') or name not in base:raise ValueError('Unknown/nonsemantic override: '+name)
        kind=build.resolve(name,base)[1]
        if isinstance(value,str) and value.startswith('{'):raise ValueError('Override must be a literal DTCG value')
        if kind=='dimension':
            if not isinstance(value,dict) or value.get('unit') not in ('px','rem') or not isinstance(value.get('value'),(int,float)):raise ValueError('Invalid dimension: '+name)
            px=value['value']*(16 if value['unit']=='rem' else 1)
            if not 0<=px<=10000:raise ValueError('Dimension out of range: '+name)
            if name.endswith('.font-size') and px<14:raise ValueError('Text roles must remain at least 14px')
            if ('control.height' in name or ('.component.' in name and name.endswith('.min-block-size'))) and px<44:raise ValueError('Control targets must remain at least 44px')
        elif kind=='fontFamily':
            if not isinstance(value,list) or not value or any(not isinstance(v,str) or not re.fullmatch(r'[A-Za-z0-9 -]{1,80}',v) for v in value):raise ValueError('Use plain font family names')
        elif kind=='color':
            if not isinstance(value,dict) or value.get('alpha',1)!=1:raise ValueError('Theme colors must be opaque for contrast checks')
        elif kind!='color':raise ValueError('Override type is not supported: '+kind)
        overrides[name]={'$type':kind,'$value':value};build.encode(value,kind)
    # Check every existing brand/mode, not just the selected one, against aliases.
    for selected_brand,modes in cfg['themes'].items():
        light=build.flatten(build.read(modes['light']))
        for selected_mode in ('light','dark'):
            patch=light
            if selected_mode=='dark':patch=patch|build.flatten(build.read(cfg['themes']['agency-default']['dark']))|build.flatten(build.read(modes['dark']))
            merged=base|patch|overrides
            pairs=[('text','canvas',4.5),('text','surface',4.5),('text-muted','surface',4.5),('on-action','action',4.5),('on-action','action-hover',4.5),('focus','surface',3),('border-strong','surface',3)]
            for fg,bg,minimum in pairs:
                a,b=sorted(luminance(build.resolve('semantic.color.'+k,merged)[0]) for k in (fg,bg))
                if (b+.05)/(a+.05)<minimum:raise ValueError(f'Contrast below {minimum}: {selected_brand}/{selected_mode} {fg}/{bg}')
    selector=f':root[data-ss-tenant="{tenant}"][data-brand="{brand}"][data-mode="{mode}"][data-density="{density}"]'
    return '/* Client theme; load after the system bundle. */\n'+selector+' {\n'+build.declarations(overrides,base|overrides)+'\n}\n'

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--config',type=Path,required=True);parser.add_argument('--out',type=Path,required=True);args=parser.parse_args()
    css=export(json.loads(args.config.read_text()))
    if args.out.exists():raise ValueError('Output exists; review and choose a new path')
    args.out.parent.mkdir(parents=True,exist_ok=True);args.out.write_text(css);print('Exported scoped tenant theme: '+str(args.out))
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,TypeError) as error:sys.exit(str(error))
