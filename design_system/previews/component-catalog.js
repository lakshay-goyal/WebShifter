/* Catalog state is temporary; JSON/CSS source changes remain explicit.
   Every reference in scope renders as a full-width section; only the preview column scrolls. */
const {entries,brands,profiles}=window.SS_CATALOG;
const root=document.documentElement;
const pane=document.querySelector('.catalog-preview'),bar=document.querySelector('.catalog-preview-bar');
const rail=document.querySelector('.catalog-library'),tools=document.querySelector('.catalog-library-tools');
const pages=document.getElementById('catalog-pages'),list=document.getElementById('catalog-list');
const search=document.getElementById('catalog-search'),scope=document.getElementById('catalog-scope');
const current=document.getElementById('catalog-current'),empty=document.getElementById('catalog-empty');
const controls=['brand','mode','density'].map(id=>document.getElementById(id));
const fonts={system:'system-ui, -apple-system, "Segoe UI", sans-serif',serif:'Georgia, "Times New Roman", serif'};
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
let overrides={},scopeEntries=[],visibleIds=[],records=new Map(),activeId=null;
let pendingTarget=null,pendingSince=0,pendingTimer=0;

brands.forEach(brand=>{const option=document.createElement('option');option.value=brand;option.textContent=brand.replaceAll('-',' ');controls[0].append(option);});

const state=()=>({brand:controls[0].value,mode:controls[1].value,density:controls[2].value,overrides});
function postTheme(frame){try{if(frame.contentWindow)frame.contentWindow.postMessage({type:'ss-preview-theme',...state()},location.origin==='null'?'*':location.origin);}catch{}}
function send(){records.forEach(record=>postTheme(record.frame));}
function exportCSS(){const s=state();document.getElementById('css-output').value=`/* Load after the system CSS. Preview only; verify all states. */\n:root[data-brand="${s.brand}"][data-mode="${s.mode}"] {\n${Object.entries(overrides).map(([key,value])=>`  ${key}: ${value};`).join('\n')||'  /* No local overrides. */'}\n}`;}
function apply(){const s=state();root.dataset.brand=s.brand;root.dataset.mode=s.mode;root.dataset.density=s.density;Object.entries(overrides).forEach(([k,v])=>root.style.setProperty(k,v));exportCSS();send();}

/* Each reference frame grows to its own content so the column scrolls as one page. */
function fit(record){const doc=record.frame.contentDocument;if(!doc||!doc.documentElement)return;const height=Math.max(doc.documentElement.scrollHeight,doc.body?doc.body.scrollHeight:0);if(height>0)record.frame.style.blockSize=height+'px';}
function scheduleFit(record){if(record.raf)return;record.raf=requestAnimationFrame(()=>{record.raf=0;fit(record);keepOnTarget();syncActive();});}
function watch(record){try{const doc=record.frame.contentDocument;if(!doc)return;record.observer?.disconnect();record.observer=new ResizeObserver(()=>scheduleFit(record));record.observer.observe(doc.documentElement);if(doc.body)record.observer.observe(doc.body);}catch{/* A frame that cannot be measured keeps its default height. */}fit(record);}

function makeSection(entry){
 const section=document.createElement('section');
 section.className='catalog-page';section.id='reference-'+entry.id;section.dataset.id=entry.id;
 const heading=document.createElement('div');heading.className='catalog-page-heading';
 const intro=document.createElement('div');
 const eyebrow=document.createElement('p');eyebrow.className='catalog-eyebrow';eyebrow.textContent=entry.kind+' / '+entry.category;
 const title=document.createElement('h3');title.id=section.id+'-title';title.tabIndex=-1;title.textContent=entry.title;
 intro.append(eyebrow,title);
 const links=document.createElement('p');links.className='catalog-page-links';
 const contract=document.createElement('a');contract.href='../'+entry.doc;contract.textContent='Read contract';
 const separator=document.createElement('span');separator.className='catalog-separator';separator.setAttribute('aria-hidden','true');separator.textContent='·';
 const source=document.createElement('a');source.href='../'+entry.html;source.target='_blank';source.rel='noopener';source.textContent='Open standalone example';
 links.append(contract,separator,source);
 heading.append(intro,links);
 section.setAttribute('aria-labelledby',title.id);
 const frame=document.createElement('iframe');frame.className='catalog-frame';frame.title=entry.title+' reference';frame.loading='lazy';
 const record={entry,section,heading:title,frame,observer:null,raf:0};
 frame.addEventListener('load',()=>{postTheme(frame);watch(record);});
 frame.src='../'+entry.html;
 section.append(heading,frame);
 records.set(entry.id,record);
 return section;
}

function visibleRecords(){return visibleIds.map(id=>records.get(id));}
function label(entry){const place=visibleIds.indexOf(entry.id)+1;return `${entry.title} · ${entry.kind} / ${entry.category} · ${place} of ${visibleIds.length}`;}
/* Keep the current library item visible below the sticky tools block. */
function revealActive(button){
 const box=button.getBoundingClientRect(),railBox=rail.getBoundingClientRect(),toolsBox=tools.getBoundingClientRect();
 if(box.top<toolsBox.bottom+4)button.scrollIntoView({block:'start'});
 else if(box.bottom>railBox.bottom-4)button.scrollIntoView({block:'end'});
}
function measureTools(){rail.style.setProperty('--catalog-tools-size',tools.offsetHeight+'px');}
function setActive(id,{force=false}={}){
 if(!force&&activeId===id)return;
 const previous=records.get(activeId);if(previous)previous.frame.removeAttribute('id');
 activeId=id;
 const record=records.get(id);
 if(record){record.frame.id='reference-frame';current.textContent=label(record.entry);}
 list.querySelectorAll('button').forEach(button=>{const isCurrent=button.dataset.id===id;if(isCurrent){button.setAttribute('aria-current','true');revealActive(button);}else button.removeAttribute('aria-current');});
}
function scrollToSection(record,smooth){pane.scrollTo({top:Math.max(0,record.section.offsetTop-bar.offsetHeight-8),behavior:smooth&&!reduceMotion.matches?'smooth':'auto'});}
/* Lazy frames above the target keep growing while the jump animates; realign until the column settles. */
function keepOnTarget(){if(!pendingTarget||performance.now()-pendingSince<350)return;const record=records.get(pendingTarget);if(record)scrollToSection(record,false);else pendingTarget=null;}
function goTo(id,smooth=true){
 const record=records.get(id);if(!record)return;
 scrollToSection(record,smooth);
 setActive(id);
 pendingTarget=id;pendingSince=performance.now();
 clearTimeout(pendingTimer);pendingTimer=setTimeout(()=>{pendingTarget=null;},1600);
}
function syncActive(){
 if(pendingTarget)return;
 const mark=pane.scrollTop+bar.offsetHeight+24;
 let candidate=null;
 for(const record of visibleRecords()){if(record.section.offsetTop<=mark)candidate=record;else break;}
 if(candidate)setActive(candidate.entry.id);
}
let ticking=false;
pane.addEventListener('scroll',()=>{if(ticking)return;ticking=true;requestAnimationFrame(()=>{ticking=false;syncActive();});},{passive:true});
['wheel','touchstart','keydown'].forEach(type=>pane.addEventListener(type,()=>{pendingTarget=null;},{passive:true}));

function renderLibrary(scoped){
 list.replaceChildren();
 const groups=new Map();
 scoped.forEach(entry=>{const key=entry.kind+' / '+entry.category;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(entry);});
 for(const [name,items] of groups){
  const heading=document.createElement('h2');heading.textContent=name;
  const ul=document.createElement('ul');
  for(const entry of items){
   const li=document.createElement('li'),button=document.createElement('button');
   button.type='button';button.textContent=entry.title;button.dataset.id=entry.id;
   if(entry.id===activeId)button.setAttribute('aria-current','true');
   button.addEventListener('click',()=>{goTo(entry.id);records.get(entry.id)?.heading.focus({preventScroll:true});});
   li.append(button);ul.append(li);
  }
  list.append(heading,ul);
 }
}
function matches(entry,query){return [entry.id,entry.title,entry.category,entry.kind].join(' ').toLowerCase().includes(query);}
function applyFilter(){
 const query=search.value.toLowerCase().trim();
 const scoped=scopeEntries.filter(entry=>matches(entry,query));
 visibleIds=scoped.map(entry=>entry.id);
 scopeEntries.forEach(entry=>{records.get(entry.id).section.hidden=!visibleIds.includes(entry.id);});
 document.getElementById('catalog-count').textContent=`${scoped.length} of ${entries.length} references`;
 empty.hidden=visibleIds.length>0;
 renderLibrary(scoped);
 if(!visibleIds.length){const previous=records.get(activeId);if(previous)previous.frame.removeAttribute('id');activeId=null;current.textContent='No references match this search.';return;}
 if(!visibleIds.includes(activeId)){setActive(visibleIds[0],{force:true});goTo(visibleIds[0],false);}
 else setActive(activeId,{force:true});
}
function build(){
 scopeEntries=entries.filter(entry=>scope.value==='all'||new Set(profiles[scope.value]?.resolved||[]).has(entry.id));
 records.forEach(record=>record.observer?.disconnect());records.clear();activeId=null;
 pages.replaceChildren(...scopeEntries.map(makeSection));
 pane.scrollTo({top:0});
 applyFilter();
 measureTools();
}
function reset(){Object.keys(overrides).forEach(k=>root.style.removeProperty(k));overrides={};apply();syncInputs();}
function hex(value){const rgb=value.match(/[\d.]+/g);return rgb&&rgb.length>=3?'#'+rgb.slice(0,3).map(n=>Math.round(Number(n)).toString(16).padStart(2,'0')).join(''):'#000000';}
function syncInputs(){const style=getComputedStyle(root);document.querySelectorAll('input[data-token]').forEach(input=>{let v=style.getPropertyValue(input.dataset.token).trim();if(input.type==='color')input.value=v.startsWith('#')?v:hex(v);else{let n=parseFloat(v);if(v.endsWith('rem'))n*=parseFloat(style.fontSize);input.value=String(n);document.getElementById(input.id+'-value').value=input.value+'px';}});for(const which of ['body','heading'])document.getElementById(which+'-font').value=style.getPropertyValue('--ss-font-'+which).includes('Georgia')?'serif':'system';}

search.addEventListener('input',applyFilter);
scope.addEventListener('change',build);
controls.forEach(c=>c.addEventListener('change',reset));
document.querySelectorAll('input[data-token]').forEach(input=>input.addEventListener('input',()=>{overrides[input.dataset.token]=input.value+(input.dataset.unit||'');apply();if(input.type==='range')document.getElementById(input.id+'-value').value=input.value+'px';}));
for(const which of ['body','heading'])document.getElementById(which+'-font').addEventListener('change',e=>{overrides['--ss-font-'+which]=fonts[e.target.value];apply();});
document.getElementById('reset').addEventListener('click',reset);
document.getElementById('viewport').addEventListener('change',e=>{records.forEach(record=>{record.frame.style.inlineSize=e.target.value;});requestAnimationFrame(()=>records.forEach(fit));});
document.getElementById('copy-css').addEventListener('click',async()=>{const output=document.getElementById('css-output');try{await navigator.clipboard.writeText(output.value);document.getElementById('copy-status').textContent='CSS copied. Save it in the project theme.';}catch{output.focus();output.select();document.getElementById('copy-status').textContent='CSS selected. Use your browser’s copy command.';}});
window.addEventListener('resize',()=>{measureTools();records.forEach(record=>{if(!record.section.hidden)scheduleFit(record);});});

apply();syncInputs();build();
