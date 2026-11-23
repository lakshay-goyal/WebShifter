/** Shared native Figma constructor: used by MCP and the local development importer. */
function ssAutoLayout(direction='HORIZONTAL'){const n=figma.createFrame();n.layoutMode=direction;n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='AUTO';return n;}
async function buildLibrary(data, options={}) {
 if(options.onlyPage===undefined&&figma.currentPage.children.length)throw new Error('Import into an empty Design file; existing content is preserved.');
 const theme=options.theme||data.theme||'agency-default-light',values=data.tokens[theme];
 if(!values)throw new Error('Unknown theme');
 await Promise.all(['Regular','Bold'].map(style=>figma.loadFontAsync({family:'Inter',style})));
 const vars={},colors=new Map(),numbers=new Map(),ledger={components:[],collections:[],theme};
 const collectionName='SS / '+theme+' / '+data.version;
 const collection=(await figma.variables.getLocalVariableCollectionsAsync()).find(c=>c.name===collectionName)||figma.variables.createVariableCollection(collectionName);
 const existingVars=new Map((await figma.variables.getLocalVariablesAsync()).filter(v=>v.variableCollectionId===collection.id).map(v=>[v.name,v]));
 collection.renameMode(collection.modes[0].modeId,'Value');ledger.collections.push(collection.id);
 const ckey=v=>{const c=rgba(v);return c?JSON.stringify([c.r,c.g,c.b,c.a].map(x=>Math.round(x*10000))):'';};
 const cssName=n=>'--ss-'+n.replace(/^semantic\./,'').replaceAll('.','-');
 function rgba(v){const n=v.match(/[\d.]+/g)?.map(Number);if(!n||n.length<3)return null;return{r:n[0]/255,g:n[1]/255,b:n[2]/255,a:n[3]??1};}
 for(const [name,value]of Object.entries(values)){
  let type,raw,scopes=[];
  if(value.startsWith('rgb(')){type='COLOR';raw=rgba(value);scopes=name.startsWith('semantic.')?['ALL_FILLS','STROKE_COLOR']:[];}
  else if(/^[-\d.]+(?:px|rem)$/.test(value)){type='FLOAT';raw=parseFloat(value)*(value.endsWith('rem')?16:1);scopes=name.startsWith('semantic.')?[/radius/.test(name)?'CORNER_RADIUS':/font-size|type\./.test(name)?'FONT_SIZE':'GAP']:[];}
  else continue;
  const variable=existingVars.get(name.replaceAll('.','/'))||figma.variables.createVariable(name.replaceAll('.','/'),collection,type);
  variable.setValueForMode(collection.modes[0].modeId,raw);variable.scopes=scopes;variable.setVariableCodeSyntax('WEB','var('+cssName(name)+')');vars[name]=variable;
  if(type==='COLOR'&&name.startsWith('semantic.color.'))colors.set(ckey(value),variable);
  if(type==='FLOAT'&&/^(space\.|type\.|semantic\.radius\.|semantic\.control\.)/.test(name))numbers.set(raw,variable);
 }
 let aliasCount=0;
 for(const [name,spec]of Object.entries(data.aliases)){
  const target=typeof spec.$value==='string'&&spec.$value.match(/^\{(.+)\}$/)?.[1];
  // Apply aliases only where the resolved theme preserves the source relationship.
  if(vars[name]&&vars[target]&&values[name]===values[target]){vars[name].setValueForMode(collection.modes[0].modeId,{type:'VARIABLE_ALIAS',id:vars[target].id});aliasCount++;}
 }
 function paint(v,usage='foreground'){const rgb=rgba(v);if(!rgb||rgb.a===0)return[];let p={type:'SOLID',color:{r:rgb.r,g:rgb.g,b:rgb.b},opacity:rgb.a};const preferred=usage==='background'?['surface','canvas','surface-subtle','action','action-hover','accent-subtle']:usage==='stroke'?['border','focus']:['text','text-muted','on-action','action','danger','success','warning','info'];const role=preferred.map(r=>'semantic.color.'+r).find(k=>ckey(values[k])===ckey(v));const token=vars[role]||colors.get(ckey(v));if(token)p=figma.variables.setBoundVariableForPaint(p,'color',token);return[p];}
 function bind(n,prop,value,role){let v=vars[role];if(!v){const prefix=prop==='fontSize'?'type.':prop==='cornerRadius'?'semantic.radius.':'space.';const key=Object.keys(vars).find(k=>k.startsWith(prefix)&&Math.abs(parseFloat(values[k])*(values[k].endsWith('rem')?16:1)-value)<.01);v=vars[key];}if(v)n.setBoundVariable(prop,v);}
 const existingStyles=await figma.getLocalTextStylesAsync();
 const body=existingStyles.find(s=>s.name==='SS / Body')||figma.createTextStyle();body.name='SS / Body';body.fontName={family:'Inter',style:'Regular'};body.fontSize=parseFloat(values['type.body'])*16;body.lineHeight={unit:'PERCENT',value:150};
 const heading=existingStyles.find(s=>s.name==='SS / Heading')||figma.createTextStyle();heading.name='SS / Heading';heading.fontName={family:'Inter',style:'Bold'};heading.fontSize=24;heading.lineHeight={unit:'PERCENT',value:125};
 const title=async(text,size=24)=>{const n=figma.createText();n.fontName={family:'Inter',style:size>=24?'Bold':'Regular'};await n.setTextStyleIdAsync(size>=24?heading.id:body.id);n.characters=text;n.fontSize=size;n.lineHeight={unit:'PERCENT',value:150};n.fills=paint(values['semantic.color.text']);return n;};
 const pages=options.pageIds?await Promise.all(options.pageIds.map(id=>figma.getNodeByIdAsync(id))):[figma.currentPage,figma.createPage(),figma.createPage()];
 if(!options.pageIds){pages[0].name='00 Start';pages[1].name='01 Components';pages[2].name='02 Layouts and journeys';}
 function box(spec){const n=ssAutoLayout('VERTICAL');n.name=spec.name||spec.tag;n.resize(Math.max(1,spec.width),Math.max(1,spec.height));n.primaryAxisSizingMode='FIXED';n.counterAxisSizingMode='FIXED';n.clipsContent=false;return n;}
 function style(n,s){n.fills=paint(s.background,'background');n.strokes=s.borderWidth?paint(s.border,'stroke'):[];n.strokeWeight=s.borderWidth||0;n.cornerRadius=s.radius||0;bind(n,'cornerRadius',s.radius);n.opacity=s.opacity??1;}
 async function text(spec){const n=figma.createText();n.name=spec.tag==='TEXT'?'label':spec.tag.toLowerCase();n.fontName={family:'Inter',style:(spec.bold||spec.css.weight>=600)?'Bold':'Regular'};await n.setTextStyleIdAsync((spec.bold||spec.css.weight>=600)?heading.id:body.id);n.characters=String(spec.text??'').replace(/\s+/g,' ').trim();n.fontSize=spec.css.fontSize||16;n.lineHeight={unit:'PIXELS',value:Math.max(n.fontSize,spec.css.lineHeight||n.fontSize*1.5)};n.fills=paint(spec.css.color);n.textDecoration=spec.css.decoration?.includes('line-through')?'STRIKETHROUGH':'NONE';n.textAutoResize='HEIGHT';n.resize(Math.max(1,spec.width),Math.max(n.fontSize,spec.css.lineHeight||n.fontSize*1.5));bind(n,'fontSize',n.fontSize);if(spec.height<=spec.css.lineHeight+3){n.textAutoResize='WIDTH_AND_HEIGHT';n.resize(Math.max(1,spec.width)+12,Math.max(n.fontSize,spec.css.lineHeight));}return n;}
 async function construct(spec){
  if(spec.image||spec.svg){const n=figma.createNodeFromSvg(spec.svg||data.placeholderSvg);const frame=figma.createFrame();frame.name=spec.image?'Illustrative product media':'Icon';frame.resize(Math.max(1,spec.width),Math.max(1,spec.height));frame.fills=[];frame.clipsContent=true;frame.appendChild(n);n.rescale(spec.image?Math.max(spec.width/n.width,spec.height/n.height):Math.min(spec.width/n.width,spec.height/n.height));n.x=(spec.width-n.width)/2;n.y=(spec.height-n.height)/2;return frame;}
  const s=spec.css;
  const decorated=spec.control||s.borderWidth||rgba(s.background)?.a>0;
  if(spec.text&&!decorated)return await text(spec);
  const n=box(spec);style(n,s);const padding=s.padding||[0,0,0,0];['paddingTop','paddingRight','paddingBottom','paddingLeft'].forEach((p,i)=>{n[p]=padding[i]||0;bind(n,p,padding[i]);});
  if(spec.text){const t=await text({...spec,width:Math.max(1,spec.width-padding[1]-padding[3]),height:spec.height});n.appendChild(t);if(['BUTTON','SUMMARY','SPAN','LABEL'].includes(spec.tag)){t.layoutSizingHorizontal='HUG';t.textAutoResize='WIDTH_AND_HEIGHT';t.resize(t.width+8,spec.css.lineHeight||20);n.counterAxisSizingMode='AUTO';n.primaryAxisSizingMode='AUTO';}else t.layoutSizingHorizontal='FILL';n.primaryAxisAlignItems=spec.tag==='TEXTAREA'?'MIN':'CENTER';return n;}
  const children=spec.children||[];
  // Group computed rows, preserving DOM order. Auto-layout owns each row's related children.
  const rows=[];
  for(const child of children){let row=rows[rows.length-1];if(!row||Math.abs(row.y-child.y)>5){row={y:child.y,children:[]};rows.push(row);}row.children.push(child);}
  let previousBottom=spec.y+padding[0];
  for(const row of rows){
   const rowHeight=Math.max(...row.children.map(c=>c.height));
   const holder=ssAutoLayout('HORIZONTAL');holder.name='Content row';holder.resize(Math.max(1,spec.width-padding[1]-padding[3]),rowHeight);holder.primaryAxisSizingMode='FIXED';holder.counterAxisSizingMode='AUTO';holder.fills=[];holder.clipsContent=false;
   n.appendChild(holder);holder.layoutSizingHorizontal='FILL';
   // Spacers preserve margins without pinning content to canvas coordinates.
   const gap=Math.max(0,row.y-previousBottom);if(gap>0){const spacer=figma.createFrame();spacer.name='Flow spacing';spacer.resize(1,gap);spacer.fills=[];n.insertChild(n.children.length-1,spacer);}
   holder.itemSpacing=Math.max(0,s.gap||0);bind(holder,'itemSpacing',holder.itemSpacing);
   for(const child of row.children){const childNode=await construct(child);holder.appendChild(childNode);}
   previousBottom=row.y+rowHeight;
  }
  if(['inline','inline-flex'].includes(s.display)||spec.tag==='LABEL'){n.counterAxisSizingMode='AUTO';for(const child of n.children){if(child.type==='FRAME'&&child.layoutMode==='HORIZONTAL'){child.layoutSizingHorizontal='HUG';child.primaryAxisSizingMode='AUTO';}}}
  return n;
 }
 // MCP runs one page per call; the local importer can construct all three sequentially.
 for(let pageIndex=0;pageIndex<pages.length;pageIndex++){
  if(options.onlyPage!==undefined&&options.onlyPage!==pageIndex)continue;
  const page=pages[pageIndex];await figma.setCurrentPageAsync(page);
  const sheet=ssAutoLayout('VERTICAL');sheet.name=options.reviewName|| (pageIndex===0?'Library guide':pageIndex===1?'Component review':'Journey review');sheet.itemSpacing=32;sheet.paddingTop=40;sheet.paddingBottom=40;sheet.paddingLeft=40;sheet.paddingRight=40;sheet.fills=paint(values['semantic.color.canvas'],'background');sheet.x=options.x||0;sheet.y=options.y||0;sheet.clipsContent=false;
  const h=await title(pageIndex===0?'Starter Shifter / Ecommerce':pageIndex===1?'Components':'Layouts and journeys',32);sheet.appendChild(h);
  if(pageIndex===0){
   for(const line of ['Shared UX. Independent client identities.','Reference release '+data.version+' · '+(data.inventoryCount||data.entries.length)+' maintained IDs','Browse components in Assets and use the pages at left.','Code and JSON tokens remain authoritative.','Sample prices, policies and status events are illustrative.','Figma mirrors reference states; runtime semantics live in code.','Default design theme: '+theme,'One-mode collections support the Starter plan.','The importer recreates the recorded default theme.'])sheet.appendChild(await title(line,16));
   ledger.cover={id:sheet.id,pageId:page.id};continue;
  }
  const items=data.entries.filter(e=>pageIndex===1?e.kind==='component':e.kind!=='component');
  for(const e of items){
   const tile=ssAutoLayout('VERTICAL');tile.name=e.id+' / Review';tile.itemSpacing=12;tile.paddingTop=24;tile.paddingBottom=24;tile.paddingLeft=24;tile.paddingRight=24;tile.fills=paint(values['semantic.color.surface'],'background');tile.clipsContent=false;
   sheet.appendChild(tile);tile.appendChild(await title(e.title,24));
   const main=figma.createComponent();main.name=e.category+'/'+e.id;main.description=e.title+' · '+e.status+' · '+data.version+'. Reference state from '+Object.keys(e.sources)[0]+'. Application states and accessibility behavior remain code contracts.';main.layoutMode='VERTICAL';main.primaryAxisSizingMode='AUTO';main.counterAxisSizingMode='FIXED';main.resize(e.tree.width,e.tree.height);main.primaryAxisSizingMode='AUTO';main.itemSpacing=0;main.fills=[];main.clipsContent=false;main.x=options.mainX||12000;main.y=ledger.components.length*1000;
   const source=await construct(e.tree);main.appendChild(source);source.layoutSizingHorizontal='FILL';
   // A named text property makes primary content directly editable on instances.
   const editable=main.findOne(n=>n.type==='TEXT'&&n.characters.length>1);
   if(editable){const key=main.addComponentProperty('Primary text','TEXT',editable.characters);editable.componentPropertyReferences={characters:key};}
   const instance=main.createInstance();tile.appendChild(instance);
   ledger.components.push({id:e.id,nodeId:main.id,reviewId:tile.id,pageId:page.id,kind:e.kind,width:instance.width,height:instance.height,properties:Object.keys(main.componentPropertyDefinitions),sourceHashes:e.sources});
  }
  if(pageIndex===1&&items.some(e=>e.id==='button')){
   const record=ledger.components.find(c=>c.id==='button'),reference=await figma.getNodeByIdAsync(record.nodeId);
   const buttons=reference.findAllWithCriteria({types:['FRAME']}).filter(n=>n.name==='ss-button');
   const names=['Style=Primary, Size=Default, State=Default','Style=Secondary, Size=Default, State=Default','Style=Danger, Size=Default, State=Default','Style=Primary, Size=Small, State=Default','Style=Primary, Size=Default, State=Disabled','Style=Primary, Size=Default, State=Loading'];
   const variants=[];
   for(let i=0;i<buttons.length;i++){const frame=buttons[i].clone();page.appendChild(frame);const c=figma.createComponentFromNode(frame);c.name=names[i];variants.push(c);}
   const set=figma.combineAsVariants(variants,page);set.name='UI / Button';set.description='Reusable button variants matching the canonical reference states.';set.x=options.x||0;set.y=sheet.height+100;set.resize(640,220);set.fills=[];
   const labelKey=set.addComponentProperty('Label','TEXT','Add to cart');
   variants.forEach((c,i)=>{c.x=24+(i%3)*200;c.y=24+Math.floor(i/3)*90;c.counterAxisSizingMode='FIXED';c.resize(170,i===3?40:44);const label=c.findOne(n=>n.type==='TEXT');if(label){label.componentPropertyReferences={characters:labelKey};label.layoutSizingHorizontal='FILL';label.textAutoResize='HEIGHT';label.resize(138,20);if(i>=4){label.componentPropertyReferences={};label.characters=i===4?'Unavailable':'Saving…';}}c.primaryAxisSizingMode='AUTO';});
   ledger.families=[{id:'button',familyNodeId:set.id,variantCount:variants.length,variantIds:variants.map(v=>v.id)}];
  }
  const typeStyles=new Map((await figma.getLocalTextStylesAsync()).map(s=>[s.name,s]));
  for(const target of [sheet,...await Promise.all(ledger.components.filter(c=>c.pageId===page.id).map(c=>figma.getNodeByIdAsync(c.nodeId)))]){
   for(const t of target.findAllWithCriteria({types:['TEXT']})){
    if(t.fontName===figma.mixed||t.fontSize===figma.mixed||t.lineHeight===figma.mixed)continue;
    const key='SS / Type / '+t.fontSize+' / '+t.fontName.style+' / '+JSON.stringify(t.lineHeight);let s=typeStyles.get(key);
    if(!s){s=figma.createTextStyle();s.name=key;s.fontName=t.fontName;s.fontSize=t.fontSize;s.lineHeight=t.lineHeight;typeStyles.set(key,s);}
    await t.setTextStyleIdAsync(s.id);
   }
  }
  ledger[pageIndex===1?'componentsReview':'journeysReview']={id:sheet.id,pageId:page.id,count:items.length};
 }
 ledger.pageIds=pages.map(p=>p.id);
 ledger.variableCount=Object.keys(vars).length;ledger.aliasCount=aliasCount;ledger.styleIds={body:body.id,heading:heading.id};
 return ledger;
}
