"""SKETCH: emit React (cva) and WordPress block skeletons from one reference contract.

Parity by construction, not by after-the-fact diffing: the variant list, slots and token
roles come from `<id>.component.json` / `<id>.pattern.json`, so the Shopify (React) and
WordPress kits start from identical names. Output is a starting skeleton for a human or
agent to finish; it is never written into the kits automatically.

    python3 tools/generate_adapters.py --id shape-divider --out /tmp/ss-gen

Writes <out>/react/<Name>.tsx and <out>/wordpress/<id>/{block.json,render.php}.
Refuses to write inside the design-system vault or an existing output file.
"""
from pathlib import Path
import argparse,json,re,sys
from vault import ROOT,Store

def pascal(id):return ''.join(part.capitalize() for part in id.split('-'))

def contract(id,store=None):
    store=store or Store();e=store.get(id)
    variants=[v for v in (e.get('preview') or {}).get('variants',[]) if v!='default'] or ['default']
    return {'id':id,'name':pascal(id),'title':e['title'],'summary':e['summary'],'variants':variants,'tokenRoles':e.get('tokenRoles',[]),'kind':e['kind'],'category':e['category'],'doc':e['doc']}

def react(c):
    cases='\n'.join(f'      "{v}": "ss-{c["id"]}--{v}",' for v in c['variants'])
    union=' | '.join(f'"{v}"' for v in c['variants'])
    return f'''// GENERATED SKETCH from design_system {c["doc"]} — finish by hand, then delete this line.
import {{ cva, type VariantProps }} from "class-variance-authority";
import type {{ HTMLAttributes }} from "react";

/** {c["summary"]} */
export const {c["id"].replace("-","_")}Variants = cva("ss-{c["id"]}", {{
  variants: {{
    variant: {{
{cases}
    }},
  }},
  defaultVariants: {{ variant: "{c["variants"][0]}" }},
}});

export type {c["name"]}Variant = {union};
export interface {c["name"]}Props extends HTMLAttributes<HTMLElement>, VariantProps<typeof {c["id"].replace("-","_")}Variants> {{}}

export function {c["name"]}({{ variant, className, ...props }}: {c["name"]}Props) {{
  // Token roles to read via CSS custom properties: {", ".join(c["tokenRoles"]) or "see contract"}
  return <div data-slot="{c["id"]}" className={{{c["id"].replace("-","_")}Variants({{ variant, className }})}} {{...props}} />;
}}
'''

def block(c):
    data={'$schema':'https://schemas.wp.org/trunk/block.json','apiVersion':3,'name':'agency/'+c['id'],'title':c['title'],'category':'design','description':c['summary'],
          'attributes':{'variant':{'type':'string','enum':c['variants'],'default':c['variants'][0]}},'supports':{'html':False,'anchor':True},'render':'file:./render.php',
          'example':{'attributes':{'variant':c['variants'][0]}}}
    php=f'''<?php
/** GENERATED SKETCH from design_system {c["doc"]}; escape every attribute and finish by hand. */
$variant = in_array( $attributes['variant'] ?? '', {json.dumps(c["variants"])}, true ) ? $attributes['variant'] : '{c["variants"][0]}';
?>
<div <?php echo get_block_wrapper_attributes( array( 'class' => 'ss-{c["id"]} ss-{c["id"]}--' . esc_attr( $variant ) ) ); ?>>
	<?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput -- inner blocks ?>
</div>
'''
    return json.dumps(data,indent=2)+'\n',php

def main():
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);p.add_argument('--id',required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
    out=a.out.resolve()
    if out.is_relative_to(ROOT.resolve()):raise ValueError('Write generated skeletons outside the shared vault')
    c=contract(a.id);files={out/'react'/(c['name']+'.tsx'):react(c)}
    meta,php=block(c);files[out/'wordpress'/c['id']/'block.json']=meta;files[out/'wordpress'/c['id']/'render.php']=php
    for path in files:
        if path.exists():raise ValueError('Refusing to overwrite '+str(path))
    for path,text in files.items():path.parent.mkdir(parents=True,exist_ok=True);path.write_text(text)
    print(json.dumps({'id':c['id'],'variants':c['variants'],'files':[str(p) for p in files]},indent=2))
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError) as error:sys.exit(str(error))
